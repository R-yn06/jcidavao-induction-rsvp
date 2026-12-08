import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approveReservation } from '../../lib/api';
import { categoryLabel, CATEGORIES } from '../../lib/categories';
import { fmtStamp } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Reservation, Status } from '../../lib/types';

type Row = Reservation & { invitations: { group_name: string; is_public: boolean; invitation_type: 'chapter' | 'individual' } | null };
const isPublic = (r: Row) => !r.invitation_id || !!r.invitations?.is_public;

export const BADGE: Record<Status, string> = {
  pending: 'bg-orange/15 text-orange', approved: 'bg-teal/20 text-[#2c7d69]',
  declined: 'bg-red-100 text-red-700', cancelled: 'bg-line text-muted',
};

const FILTERS: (Status | 'all')[] = ['all', 'pending', 'approved', 'declined', 'cancelled'];

export default function Reservations() {
  const [params, setParams] = useSearchParams();
  const filter = (params.get('status') as Status | 'all') ?? 'all';
  const [q, setQ] = useState('');
  const [source, setSource] = useState('all');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('reservations').select('*, invitations(group_name, is_public, invitation_type)').order('created_at', { ascending: false });
    setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => (filter === 'all' || r.status === filter) &&
      (source === 'all' || (source === 'public' ? isPublic(r) : !isPublic(r) && r.category === source)) &&
      (!needle || [r.name, r.email, r.local_org, r.reference, r.position, r.invitations?.group_name ?? ''].some((v) => v.toLowerCase().includes(needle))));
  }, [rows, filter, q, source]);

  async function approve(r: Row) {
    setBusyId(r.id); setMsg('');
    try {
      const res = await approveReservation(r.id);
      setMsg(res.emailSent ? `Approved ${r.reference}. QR ticket emailed to ${r.email}.` : `Approved ${r.reference}, but the email failed: ${res.emailError}. Open it to resend.`);
    } catch (e) { setMsg((e as Error).message); }
    setBusyId(null); void load();
  }

  async function decline(r: Row) {
    const reason = window.prompt(`Decline ${r.name}'s RSVP? Optional reason (not emailed):`, '');
    if (reason === null) return;
    setBusyId(r.id);
    const { error } = await supabase.rpc('admin_set_status', { p_id: r.id, p_status: 'declined', p_reason: reason });
    setMsg(error ? error.message : `Declined ${r.reference}. No email was sent.`);
    setBusyId(null); void load();
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl">Reservations</h1>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-md border border-line bg-white p-1">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setParams(f === 'all' ? {} : { status: f })}
              className={`rounded px-3 py-1.5 text-sm font-semibold capitalize ${filter === f ? 'bg-navy text-white' : 'text-muted hover:text-ink'}`}>{f}</button>))}
        </div>
        <input className="input !w-64" placeholder="Search name, email, org, reference" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select className="input !w-56" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Filter by source">
          <option value="all">All sources</option><option value="public">Public RSVP</option>
          {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {msg && <p className="card !p-3 text-sm" role="status">{msg}</p>}
      <div className="card overflow-x-auto !p-0">
        <table className="w-full">
          <thead className="border-b border-line"><tr><th className="th">Reference</th><th className="th">Attendee</th><th className="th">Chapter / Organization</th><th className="th">Invitation</th><th className="th">Status</th><th className="th">Submitted</th><th className="th" /></tr></thead>
          <tbody className="divide-y divide-line">
            {rows === null && <tr><td className="td text-muted" colSpan={7}>Loading…</td></tr>}
            {rows && shown.length === 0 && <tr><td className="td text-muted" colSpan={7}>No reservations found.</td></tr>}
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="td font-mono text-xs"><Link to={`/admin/reservations/${r.id}`} className="text-jci underline">{r.reference}</Link></td>
                <td className="td"><div className="font-semibold">{r.name}</div><div className="text-xs text-muted">{r.email}</div></td>
                <td className="td"><div>{r.invitations?.invitation_type === 'individual' ? 'Not affiliated' : r.local_org}</div><div className="text-xs text-muted">{r.position}</div></td>
                <td className="td text-sm">{!isPublic(r) ? <><Link to={`/admin/invitations/${r.invitation_id}`} className="text-jci underline">{r.invitations?.group_name}</Link><div className="text-xs text-muted">{r.invitations?.invitation_type === 'individual' ? 'Individual / Special' : categoryLabel(r.category)}</div></> : <span className="text-muted">Public RSVP</span>}</td>
                <td className="td"><span className={`badge capitalize ${BADGE[r.status]}`}>{r.status}</span></td>
                <td className="td text-xs text-muted">{fmtStamp(r.created_at)}</td>
                <td className="td whitespace-nowrap text-right">
                  {r.status === 'pending' && (<>
                    <button className="btn btn-primary !px-3 !py-1.5" disabled={busyId === r.id} onClick={() => approve(r)}>{busyId === r.id ? '…' : 'Approve'}</button>{' '}
                    <button className="btn btn-danger !px-3 !py-1.5" disabled={busyId === r.id} onClick={() => decline(r)}>Decline</button></>)}
                </td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
