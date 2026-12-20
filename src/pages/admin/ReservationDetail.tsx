import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AdminTravelEditor from '../../components/AdminTravelEditor';
import { AdminHistory } from '../../components/ClaimHistory';
import { approveReservation } from '../../lib/api';
import { categoryLabel } from '../../lib/categories';
import { fmtStamp } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { HistoryEntry, Reservation, Ticket } from '../../lib/types';
import { BADGE } from './Reservations';

function TicketCard({ t, reload }: { t: Ticket; reload: () => void }) {
  const [qr, setQr] = useState('');
  const [seat, setSeat] = useState(t.seat_label ?? '');
  const [msg, setMsg] = useState('');
  useEffect(() => { QRCode.toDataURL(t.code, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then(setQr); }, [t.code]);

  async function saveSeat() {
    const { error } = await supabase.from('tickets').update({ seat_label: seat.trim() || null }).eq('id', t.id);
    setMsg(error ? error.message : 'Seat saved');
    reload();
  }
  async function undo() {
    if (!window.confirm('Undo this check-in?')) return;
    await supabase.from('tickets').update({ checked_in_at: null, checked_in_by: null }).eq('id', t.id);
    reload();
  }

  return (
    <div className={`card !p-4 ${t.status === 'revoked' ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between text-sm font-semibold">
        <span>QR ticket</span>
        {t.status === 'revoked' ? <span className="badge bg-red-100 text-red-700">Revoked</span>
          : t.checked_in_at ? <span className="badge bg-teal/20 text-[#2c7d69]">Checked in</span> : <span className="badge bg-line text-muted">Not yet in</span>}
      </div>
      {qr && <img src={qr} alt="Ticket QR code" className="mx-auto my-3 h-40 w-40" />}
      <p className="break-all text-center font-mono text-[10px] text-muted">{t.code}</p>
      <label className="label mt-3" htmlFor={`seat-${t.id}`}>Seat (optional)</label>
      <div className="flex gap-2">
        <input id={`seat-${t.id}`} className="input" value={seat} maxLength={20} placeholder="e.g. A12" onChange={(e) => setSeat(e.target.value)} />
        <button className="btn btn-ghost" onClick={saveSeat}>Save</button>
      </div>
      {msg && <p className="mt-1 text-xs text-muted">{msg}</p>}
      {t.checked_in_at && <p className="mt-2 text-xs text-muted">In at {fmtStamp(t.checked_in_at)} · <button className="underline" onClick={undo}>Undo</button></p>}
    </div>
  );
}

export default function ReservationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [r, setR] = useState<(Reservation & { invitations: { group_name: string; is_public?: boolean; invitation_type?: 'chapter' | 'individual' } | null }) | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [{ data: res }, { data: tix }, { data: hist }] = await Promise.all([
      supabase.from('reservations').select('*, invitations(group_name, is_public, invitation_type)').eq('id', id!).maybeSingle(),
      supabase.from('tickets').select('*').eq('reservation_id', id!).order('ticket_no'),
      supabase.from('reservation_history').select('*').eq('reservation_id', id!).order('created_at', { ascending: false }),
    ]);
    setHistory((hist ?? []) as HistoryEntry[]);
    if (!res) setMissing(true); else { setR(res as Reservation & { invitations: { group_name: string; is_public?: boolean; invitation_type?: 'chapter' | 'individual' } | null }); setTickets((tix ?? []) as Ticket[]); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<string>) {
    setBusy(true); setMsg('');
    try { setMsg(await fn()); } catch (e) { setMsg((e as Error).message); }
    setBusy(false); void load();
  }
  const setStatus = (status: string, reason?: string, ok = 'Updated.') => run(async () => {
    const { error } = await supabase.rpc('admin_set_status', { p_id: r!.id, p_status: status, p_reason: reason ?? null });
    if (error) throw new Error(error.message.includes('over_capacity') ? 'Not enough capacity to reopen this RSVP.' : error.message);
    return ok;
  });
  function deleteReservation() {
    if (!r || (r.status !== 'pending' && r.status !== 'approved')) return;
    const nextStatus = r.status === 'pending' ? 'declined' : 'cancelled';
    const reason = nextStatus === 'declined' ? window.prompt('Optional reason (not emailed):', '') : undefined;
    if (reason === null) return;
    if (!window.confirm(`Delete this reservation? It will be ${nextStatus}, and its QR ticket${tickets.length === 1 ? '' : 's'} will be revoked. The reservation record will remain in the reservations list.`)) return;
    void setStatus(
      nextStatus,
      reason,
      nextStatus === 'declined' ? 'Reservation declined. Tickets revoked.' : 'Reservation cancelled. Tickets revoked.',
    );
  }
  const approve = (resend = false) => run(async () => {
    const res = await approveReservation(r!.id);
    return res.emailSent ? `${resend ? 'Email resent' : 'Approved'}. QR ticket emailed to ${r!.email}.` : `Saved, but the email failed: ${res.emailError}`;
  });
  async function permanentlyDeleteReservation() {
    if (!r || (r.status !== 'declined' && r.status !== 'cancelled')) return;
    const confirmation = window.prompt(
      `This permanently deletes the reservation, its tickets, history, and travel records. Type ${r.reference} to confirm.`,
    );
    if (confirmation === null) return;
    if (confirmation.trim() !== r.reference) {
      setMsg('Reference did not match. The reservation was not deleted.');
      return;
    }

    setBusy(true);
    setMsg('');
    try {
      const { error } = await supabase.rpc('admin_delete_reservation', { p_id: r.id });
      if (error) throw new Error(error.message);
      navigate('/admin/reservations', { replace: true });
    } catch (e) {
      setMsg(`Could not permanently delete this reservation: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (missing) return <p>Reservation not found. <Link className="text-jci underline" to="/admin/reservations">Back</Link></p>;
  if (!r) return <p className="text-muted">Loading…</p>;

  return (
    <div className="space-y-6">
      <Link to="/admin/reservations" className="text-sm text-jci underline">← All reservations</Link>
      <div className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="font-mono text-xs text-muted">{r.reference}</p><h1 className="text-2xl">{r.name}</h1></div>
          <span className={`badge capitalize ${BADGE[r.status]}`}>{r.status}</span>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-xs text-muted">Email</dt><dd className="break-all font-semibold">{r.email}</dd></div>
          <div><dt className="text-xs text-muted">{r.invitation_id ? 'Chapter' : 'Local Organization'}</dt><dd className="font-semibold">{r.invitations?.invitation_type === 'individual' ? 'Not affiliated' : r.local_org}</dd></div>
          <div><dt className="text-xs text-muted">Position</dt><dd className="font-semibold">{r.position}</dd></div>
          {r.mobile && <div><dt className="text-xs text-muted">Mobile</dt><dd className="font-semibold"><a className="underline" href={`tel:${r.mobile.replace(/[^0-9+]/g, '')}`}>{r.mobile}</a></dd></div>}
          {r.messenger && <div><dt className="text-xs text-muted">Messenger</dt><dd className="break-all"><a className="text-jci underline" href={r.messenger} target="_blank" rel="noopener noreferrer">{r.messenger}</a></dd></div>}
          <div><dt className="text-xs text-muted">Source</dt><dd>{r.invitation_id && !r.invitations?.is_public ? <><Link className="text-jci underline" to={`/admin/invitations/${r.invitation_id}`}>{r.invitations?.group_name}</Link> · {r.invitations?.invitation_type === 'individual' ? 'Individual / Special' : categoryLabel(r.category)}</>
            : <>Public RSVP</>}</dd></div>
          <div><dt className="text-xs text-muted">Submitted</dt><dd>{fmtStamp(r.created_at)}</dd></div>
          {r.reviewed_at && <div><dt className="text-xs text-muted">Reviewed</dt><dd>{fmtStamp(r.reviewed_at)}</dd></div>}
          {r.status === 'approved' && <div><dt className="text-xs text-muted">Ticket email</dt>
            <dd>{r.email_sent_at ? `Sent ${fmtStamp(r.email_sent_at)}` : <span className="text-red-700">Not sent{r.email_error ? `: ${r.email_error}` : ''}</span>}</dd></div>}
          {r.decline_reason && <div><dt className="text-xs text-muted">Reason</dt><dd>{r.decline_reason}</dd></div>}
        </dl>
        <div className="flex flex-wrap gap-3 border-t border-line pt-4">
          {r.status === 'pending' && (
            <button className="btn btn-primary" disabled={busy} onClick={() => approve()}>{busy ? 'Working…' : 'Approve and email ticket'}</button>
          )}
          {r.status === 'approved' && (
            <button className="btn btn-ghost" disabled={busy} onClick={() => approve(true)}>{r.email_sent_at ? 'Resend ticket email' : 'Send ticket email'}</button>
          )}
          {(r.status === 'pending' || r.status === 'approved') && (
            <button className="btn btn-danger" disabled={busy} onClick={deleteReservation}>Delete reservation</button>
          )}
          {(r.status === 'declined' || r.status === 'cancelled') && (
            <>
              <button className="btn btn-ghost" disabled={busy} onClick={() => setStatus('pending', undefined, 'Reopened as pending. The old QR is invalid; approval will issue a new ticket.')}>Reopen as pending</button>
              <button className="btn btn-danger" disabled={busy} onClick={() => void permanentlyDeleteReservation()}>Permanently delete reservation</button>
            </>)}
        </div>
        {msg && <p className="text-sm" role="status">{msg}</p>}
      </div>

      {tickets.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg">QR ticket</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tickets.map((t) => <TicketCard key={t.id} t={t} reload={load} />)}
          </div>
        </section>)}

      {r.invitation_id && (r.status === 'pending' || r.status === 'approved') && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg">Travel</h2>
            {!r.invitations?.is_public && <p className="text-sm text-muted">Shared with everyone on the {r.invitations?.group_name} invitation. Changes here also appear on its invitation page.</p>}
          </div>
          <AdminTravelEditor invitationId={r.invitation_id} />
        </section>)}

      {history.length > 0 && (
        <section className="card">
          <h2 className="mb-3 text-lg">History</h2>
          <AdminHistory entries={history} />
        </section>)}
    </div>
  );
}
