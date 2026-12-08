import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { categoryLabel, CATEGORIES, inviteLink } from '../../lib/categories';
import { isTravelling, shortRegion } from '../../lib/regions';
import { supabase } from '../../lib/supabase';
import type { Invitation } from '../../lib/types';
import InvitationForm from './InvitationForm';

type Row = Invitation & { claimed: number; approved: number };

export default function Invitations() {
  const nav = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [cat, setCat] = useState('all');
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    const [{ data: invs }, { data: res }] = await Promise.all([
      supabase.from('invitations').select('*').eq('is_public', false).order('created_at', { ascending: false }),
      supabase.from('reservations').select('invitation_id, status').not('invitation_id', 'is', null),
    ]);
    setRows(((invs ?? []) as Invitation[]).map((i) => {
      const mine = (res ?? []).filter((r) => r.invitation_id === i.id);
      return { ...i, claimed: mine.filter((r) => r.status === 'pending' || r.status === 'approved').length, approved: mine.filter((r) => r.status === 'approved').length };
    }));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => (rows ?? []).filter((r) => cat === 'all' || r.category === cat), [rows, cat]);
  const totals = useMemo(() => (rows ?? []).filter((r) => r.status === 'active')
    .reduce((t, r) => ({ slots: t.slots + r.slots, claimed: t.claimed + r.claimed }), { slots: 0, claimed: 0 }), [rows]);

  async function copy(r: Row) {
    await navigator.clipboard.writeText(inviteLink(r.short_code));
    setCopied(r.id); setTimeout(() => setCopied(''), 2000);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl">Invitations</h1>
          <p className="text-sm text-muted">Active invitations: {totals.claimed} of {totals.slots} slots claimed.</p></div>
        {!creating && <button className="btn btn-primary" onClick={() => setCreating(true)}>New invitation</button>}
      </div>
      {creating && <InvitationForm onCancel={() => setCreating(false)} onSaved={(id, msg) => nav(`/admin/invitations/${id}`, { state: { msg } })} />}
      <select className="input !w-60" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category">
        <option value="all">All categories</option>
        {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <div className="card overflow-x-auto !p-0">
        <table className="w-full">
          <thead className="border-b border-line"><tr><th className="th">Invitee / Group</th><th className="th">Type</th><th className="th">Category</th><th className="th">Region</th><th className="th">Contact</th><th className="th">Claimed</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody className="divide-y divide-line">
            {rows === null && <tr><td className="td text-muted" colSpan={8}>Loading…</td></tr>}
            {rows && shown.length === 0 && <tr><td className="td text-muted" colSpan={8}>No invitations yet.</td></tr>}
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="td"><Link to={`/admin/invitations/${r.id}`} className="font-semibold text-jci underline">{r.group_name}</Link>
                  <div className="font-mono text-xs text-muted">/i/{r.short_code}</div></td>
                <td className="td text-sm">{r.invitation_type === 'individual' ? 'Individual / Special' : 'Chapter'}</td>
                <td className="td text-sm">{categoryLabel(r.category)}</td>
                <td className="td text-sm">{shortRegion(r.region)}{isTravelling(r.region) && <div className="text-xs text-jci">Travelling</div>}</td>
                <td className="td"><div>{r.contact_name}</div><div className="text-xs text-muted">{r.contact_email}</div></td>
                <td className="td"><span className="font-semibold">{r.claimed} / {r.slots}</span><div className="text-xs text-muted">{r.approved} approved</div></td>
                <td className="td">{r.status === 'active' ? <span className="badge bg-teal/20 text-[#2c7d69]">Active</span> : <span className="badge bg-line text-muted">Revoked</span>}
                  {r.emailed_at && <div className="mt-1 text-xs text-muted">Link emailed</div>}</td>
                <td className="td whitespace-nowrap text-right">
                  {r.status === 'active' && <button className="btn btn-ghost !px-3 !py-1.5" onClick={() => copy(r)}>{copied === r.id ? 'Copied' : 'Copy link'}</button>}
                </td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
