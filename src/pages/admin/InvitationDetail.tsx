import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AdminHistory } from '../../components/ClaimHistory';
import type { AdminFlight, AdminStay } from '../../lib/adminTravel';
import { isTravelling, regionLabel } from '../../lib/regions';
import { fmtClock, fmtDay, trackUrl } from '../../lib/travel';
import { approveReservation, sendInvitationEmail } from '../../lib/api';
import { categoryLabel, inviteLink } from '../../lib/categories';
import { fmtStamp } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { HistoryEntry, Invitation, Reservation } from '../../lib/types';
import InvitationForm from './InvitationForm';
import { BADGE } from './Reservations';

export default function InvitationDetail() {
  const { id } = useParams();
  const [inv, setInv] = useState<Invitation | null>(null);
  const [claims, setClaims] = useState<Reservation[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [chapterName, setChapterName] = useState<string | null>(null);
  const [travel, setTravel] = useState<{ flights: (AdminFlight & { pax: string[] })[]; stays: (AdminStay & { pax: string[] })[] }>({ flights: [], stays: [] });
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const location = useLocation();
  const [msg, setMsg] = useState<string>((location.state as { msg?: string } | null)?.msg ?? '');

  const load = useCallback(async () => {
    const [{ data: i }, { data: r }, { data: h }] = await Promise.all([
      supabase.from('invitations').select('*').eq('id', id!).maybeSingle(),
      supabase.from('reservations').select('*').eq('invitation_id', id!).order('created_at'),
      supabase.from('reservation_history').select('*').eq('invitation_id', id!).order('created_at', { ascending: false }),
    ]);
    if (!i) { setMissing(true); return; }
    const invRow = i as Invitation, claimRows = (r ?? []) as Reservation[];
    setInv(invRow); setClaims(claimRows); setHistory((h ?? []) as HistoryEntry[]);
    const active = new Map(claimRows.filter((c) => c.status === 'pending' || c.status === 'approved').map((c) => [c.id, c.name]));
    const [{ data: ch }, { data: fl }, { data: st }] = await Promise.all([
      invRow.chapter_id ? supabase.from('chapters').select('name').eq('id', invRow.chapter_id).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from('travel_flights').select('*, travel_flight_passengers(reservation_id)').eq('invitation_id', id!).order('flight_date'),
      supabase.from('travel_stays').select('*, travel_stay_guests(reservation_id)').eq('invitation_id', id!),
    ]);
    setChapterName((ch as { name: string } | null)?.name ?? null);
    const names = (rows: { reservation_id: string }[] | null) => (rows ?? []).map((x) => active.get(x.reservation_id)).filter(Boolean) as string[];
    type Pax = { reservation_id: string }[];
    setTravel({
      flights: ((fl ?? []) as (AdminFlight & { travel_flight_passengers: Pax })[]).map((f) => ({ ...f, pax: names(f.travel_flight_passengers) })),
      stays: ((st ?? []) as (AdminStay & { travel_stay_guests: Pax })[]).map((x) => ({ ...x, pax: names(x.travel_stay_guests) })),
    });
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<string>) {
    setBusy(true); setMsg('');
    try { setMsg(await fn()); } catch (e) { setMsg((e as Error).message); }
    setBusy(false); void load();
  }
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const { error } = await supabase.rpc(name, args);
    if (error) throw new Error(error.message.includes('over_capacity') ? 'Not enough event capacity for this.' : error.message);
  };

  if (missing) return <p>Invitation not found. <Link className="text-jci underline" to="/admin/invitations">Back</Link></p>;
  if (!inv) return <p className="text-muted">Loading…</p>;

  const link = inviteLink(inv.id, inv.code);
  const active = claims.filter((c) => c.status === 'pending' || c.status === 'approved');
  const pending = claims.filter((c) => c.status === 'pending');

  const approveAll = () => run(async () => {
    let sent = 0; const failed: string[] = [];
    for (const c of pending) {
      try { const r = await approveReservation(c.id); if (r.emailSent) sent++; else failed.push(c.name); }
      catch { failed.push(c.name); }
    }
    return `Approved and emailed ${sent}.${failed.length ? ` Problems with: ${failed.join(', ')}. Open each to retry.` : ''}`;
  });

  return (
    <div className="space-y-6">
      <Link to="/admin/invitations" className="text-sm text-jci underline">← All invitations</Link>

      {editing ? <InvitationForm inv={inv} onCancel={() => setEditing(false)} onSaved={(_id, m) => { setEditing(false); setMsg(m); void load(); }} /> : (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="eyebrow">{categoryLabel(inv.category)}</p><h1 className="mt-1 text-2xl">{inv.group_name}</h1></div>
            {inv.status === 'active' ? <span className="badge bg-teal/20 text-[#2c7d69]">Active</span> : <span className="badge bg-line text-muted">Revoked</span>}
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-xs text-muted">Slots claimed</dt><dd className="text-xl font-bold">{active.length} / {inv.slots}</dd></div>
            <div><dt className="text-xs text-muted">Chapter</dt><dd className="font-semibold">{chapterName || '—'}</dd></div>
            <div><dt className="text-xs text-muted">Region</dt><dd className="font-semibold">{regionLabel(inv.region)}
              <span className={`ml-1 text-xs font-normal ${isTravelling(inv.region) ? 'text-jci' : 'text-muted'}`}>{isTravelling(inv.region) ? '(asks for travel)' : '(local)'}</span></dd></div>
            <div><dt className="text-xs text-muted">Contact person</dt><dd className="font-semibold">{inv.contact_name || '—'}</dd></div>
            <div><dt className="text-xs text-muted">Contact email</dt><dd className="break-all font-semibold">{inv.contact_email || '—'}</dd></div>
            <div><dt className="text-xs text-muted">Link emailed</dt><dd>{inv.emailed_at ? fmtStamp(inv.emailed_at) : 'Not yet'}</dd></div>
            {inv.notes && <div className="sm:col-span-4"><dt className="text-xs text-muted">Notes</dt><dd>{inv.notes}</dd></div>}
          </dl>
          {inv.status === 'active' && (
            <div>
              <label className="label" htmlFor="link">Invitation link</label>
              <div className="flex gap-2">
                <input id="link" className="input font-mono text-xs" readOnly value={link} onFocus={(e) => e.target.select()} />
                <button className="btn btn-ghost" onClick={() => navigator.clipboard.writeText(link).then(() => setMsg('Link copied.'))}>Copy</button>
              </div>
            </div>)}
          <div className="flex flex-wrap gap-3 border-t border-line pt-4">
            {inv.status === 'active' && (
              <button className="btn btn-primary" disabled={busy || !inv.contact_email} title={inv.contact_email ? '' : 'Add a contact email first'}
                onClick={() => run(async () => { await sendInvitationEmail(inv.id); return `Invitation emailed to ${inv.contact_email}.`; })}>
                {inv.emailed_at ? 'Resend link by email' : 'Email link to contact'}</button>)}
            <button className="btn btn-ghost" disabled={busy} onClick={() => setEditing(true)}>Edit / change slots</button>
            {pending.length > 0 && <button className="btn btn-ghost" disabled={busy} onClick={() => { if (window.confirm(`Approve ${pending.length} pending and email their QR tickets?`)) void approveAll(); }}>Approve all pending ({pending.length})</button>}
            {inv.status === 'active' ? (<>
              <button className="btn btn-ghost" disabled={busy} onClick={() => { if (window.confirm('Make a new link? The current link stops working.')) void run(async () => { await rpc('admin_regenerate_invitation_code', { p_id: inv.id }); return 'New link created. Send it to the contact again.'; }); }}>New link</button>
              <button className="btn btn-danger" disabled={busy} onClick={() => { if (window.confirm('Revoke this invitation? The link stops working and unclaimed slots return to capacity. Existing claims stay.')) void run(async () => { await rpc('admin_set_invitation_status', { p_id: inv.id, p_status: 'revoked' }); return 'Invitation revoked.'; }); }}>Revoke</button>
            </>) : (
              <button className="btn btn-ghost" disabled={busy} onClick={() => run(async () => { await rpc('admin_set_invitation_status', { p_id: inv.id, p_status: 'active' }); return 'Invitation reactivated.'; })}>Reactivate</button>)}
          </div>
          {msg && <p className="text-sm" role="status">{msg}</p>}
        </div>)}

      <section>
        <h2 className="mb-3 text-lg">Claims</h2>
        <div className="card overflow-x-auto !p-0">
          <table className="w-full">
            <thead className="border-b border-line"><tr><th className="th">Attendee</th><th className="th">Position / Chapter</th><th className="th">Mobile</th><th className="th">Status</th><th className="th">Claimed</th></tr></thead>
            <tbody className="divide-y divide-line">
              {claims.length === 0 && <tr><td className="td text-muted" colSpan={5}>No one has claimed a slot yet.</td></tr>}
              {claims.map((c) => (
                <tr key={c.id}>
                  <td className="td"><Link to={`/admin/reservations/${c.id}`} className="font-semibold text-jci underline">{c.name}</Link><div className="text-xs text-muted">{c.email}</div></td>
                  <td className="td"><div>{c.position}</div><div className="text-xs text-muted">{c.local_org}</div></td>
                  <td className="td text-sm">{c.mobile}</td>
                  <td className="td"><span className={`badge capitalize ${BADGE[c.status]}`}>{c.status}</span></td>
                  <td className="td text-xs text-muted">{fmtStamp(c.created_at)}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
      </section>

      {isTravelling(inv.region) && (
        <section className="card space-y-4">
          <div className="flex items-center justify-between"><h2 className="text-lg">Travel</h2><Link to="/admin/travel" className="text-sm text-jci underline">Travel board</Link></div>
          {travel.flights.length === 0 && travel.stays.length === 0 && <p className="text-sm text-muted">No flights or accommodation added yet.</p>}
          {travel.flights.length > 0 && (
            <ul className="divide-y divide-line text-sm">
              {travel.flights.map((f) => (
                <li key={f.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span><span className="badge mr-2 bg-mist text-muted">{f.direction === 'arrival' ? 'Arrival' : 'Departure'}</span>
                    <a href={trackUrl(f.flight_no)} target="_blank" rel="noopener noreferrer" className="font-semibold text-jci underline">{f.flight_no}</a>
                    {f.airline ? ` · ${f.airline}` : ''}{f.airport ? ` · ${f.direction === 'arrival' ? 'from' : 'to'} ${f.airport}` : ''}</span>
                  <span className="text-muted">{fmtDay(f.flight_date)}{f.flight_time ? ` · ${fmtClock(f.flight_time)}` : ''} · {f.pax.join(', ') || 'no one assigned'}</span>
                </li>))}
            </ul>)}
          {travel.stays.length > 0 && (
            <ul className="divide-y divide-line text-sm">
              {travel.stays.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span><span className="badge mr-2 bg-mist text-muted">Stay</span><span className="font-semibold">{s.name}</span> · {s.address}</span>
                  <span className="text-muted">{s.check_in ? fmtDay(s.check_in) : '—'} → {s.check_out ? fmtDay(s.check_out) : '—'} · {s.pax.join(', ') || 'no one assigned'}</span>
                </li>))}
            </ul>)}
        </section>)}

      <section className="card">
        <h2 className="mb-3 text-lg">History</h2>
        <AdminHistory entries={history} showAttendee />
      </section>
    </div>
  );
}
