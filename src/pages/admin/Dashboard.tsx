import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toLocalInput } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { EventSettings } from '../../lib/types';

interface Stats { used: number; invHeld: number; invSlots: number; invClaimed: number; pending: number; approved: number; declined: number; cancelled: number; requests: number; tickets: number; checkedIn: number }

function Stat({ label, value, tone = 'text-ink', hint }: { label: string; value: string | number; tone?: string; hint?: string }) {
  return <div className="card !p-4"><div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div><div className={`mt-1 text-3xl font-bold ${tone}`}>{value}</div>{hint && <div className="text-xs text-muted">{hint}</div>}</div>;
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-md border border-line p-3">
      <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 accent-orange" />
    </label>
  );
}

export default function Dashboard() {
  const [s, setS] = useState<EventSettings | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [{ data: ev }, { data: res }, { data: tix }, { data: used }, { data: invs }] = await Promise.all([
      supabase.from('event_settings').select('*').single(),
      supabase.from('reservations').select('status, invitation_id'),
      supabase.from('tickets').select('checked_in_at').eq('status', 'valid'),
      supabase.rpc('capacity_used'),
      supabase.from('invitations').select('id, slots').eq('status', 'active').eq('is_public', false),
    ]);
    setS((cur) => cur ?? (ev as EventSettings | null));
    const st: Stats = { used: (used as number | null) ?? 0, invHeld: 0, invSlots: 0, invClaimed: 0, pending: 0, approved: 0, declined: 0, cancelled: 0, requests: res?.length ?? 0, tickets: tix?.length ?? 0, checkedIn: (tix ?? []).filter((t) => t.checked_in_at).length };
    for (const r of res ?? []) st[r.status as 'pending' | 'approved' | 'declined' | 'cancelled'] += 1;
    for (const i of invs ?? []) {
      const n = (res ?? []).filter((r) => r.invitation_id === i.id && (r.status === 'pending' || r.status === 'approved')).length;
      st.invSlots += i.slots; st.invClaimed += n; st.invHeld += Math.max(i.slots - n, 0);
    }
    setStats(st);
  }, []);

  useEffect(() => { void load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!s) return;
    setMsg('');
    const { error } = await supabase.from('event_settings').update({
      title: s.title, venue: s.venue || null, starts_at: s.starts_at, capacity: s.capacity,
      rsvp_open: s.rsvp_open, show_public_count: s.show_public_count,
    }).eq('id', true);
    setMsg(error ? `Could not save: ${error.message}` : 'Saved.');
    void load();
  }

  if (!s || !stats) return <p className="text-muted">Loading…</p>;
  const reserved = stats.used;
  const left = Math.max(s.capacity - reserved, 0);
  const set = <K extends keyof EventSettings>(k: K, v: EventSettings[K]) => setS({ ...s, [k]: v });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl">Dashboard</h1>
        <p className="text-sm text-muted">Capacity in use = pending and approved RSVPs + unclaimed slots held by active invitations. Refreshes every 15 seconds.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Reserved" value={`${reserved} / ${s.capacity}`} tone="text-jci" />
        <Stat label="Seats left" value={left} tone="text-teal" />
        <Stat label="Pending review" value={stats.pending} tone="text-orange" />
        <Stat label="Approved" value={stats.approved} />
        <Stat label="Checked in" value={`${stats.checkedIn} / ${stats.tickets}`} tone="text-cyan" />
        <Stat label="Declined" value={stats.declined} />
        <Stat label="Cancelled" value={stats.cancelled} />
        <Stat label="RSVP requests" value={stats.requests} />
        <Stat label="Invitation slots claimed" value={`${stats.invClaimed} / ${stats.invSlots}`} tone="text-jci" />
        <Stat label="Held for invitations" value={stats.invHeld} hint="Unclaimed slots" />
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="flex h-full"><div className="bg-jci" style={{ width: `${Math.min(100, (stats.approved / Math.max(s.capacity, 1)) * 100)}%` }} />
          <div className="bg-orange" style={{ width: `${Math.min(100, (stats.pending / Math.max(s.capacity, 1)) * 100)}%` }} />
          <div className="bg-cyan/50" style={{ width: `${Math.min(100, (stats.invHeld / Math.max(s.capacity, 1)) * 100)}%` }} /></div>
      </div>
      <div className="flex gap-3">
        <Link to="/admin/reservations?status=pending" className="btn btn-primary">Review pending RSVPs</Link>
        <Link to="/admin/invitations" className="btn btn-ghost">Invitations</Link>
        <Link to="/admin/checkin" className="btn btn-ghost">Open check-in</Link>
      </div>

      <form onSubmit={save} className="card space-y-4">
        <h2 className="text-lg">Event settings</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="label" htmlFor="t">Event title</label><input id="t" className="input" required value={s.title} onChange={(e) => set('title', e.target.value)} /></div>
          <div><label className="label" htmlFor="v">Venue</label><input id="v" className="input" value={s.venue ?? ''} onChange={(e) => set('venue', e.target.value)} /></div>
          <div><label className="label" htmlFor="d">Date and time</label>
            <input id="d" type="datetime-local" className="input" value={toLocalInput(s.starts_at)} onChange={(e) => set('starts_at', e.target.value ? new Date(e.target.value).toISOString() : null)} /></div>
          <div><label className="label" htmlFor="c">Capacity (seats)</label><input id="c" type="number" min={0} className="input" value={s.capacity} onChange={(e) => set('capacity', Math.max(0, Number(e.target.value) || 0))} /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle checked={s.rsvp_open} onChange={(v) => set('rsvp_open', v)} label="Accept public RSVPs" hint="The open form on the home page. Invitation links work either way." />
          <Toggle checked={s.show_public_count} onChange={(v) => set('show_public_count', v)} label="Show seats left publicly" hint="Shows the reserved count on the public page." />
        </div>
        {reserved > s.capacity && <p className="text-sm text-orange">RSVPs exceed this capacity. Existing RSVPs stay valid; new ones are blocked.</p>}
        <div className="flex items-center gap-3"><button className="btn btn-primary">Save settings</button>{msg && <span className="text-sm text-muted" role="status">{msg}</span>}</div>
      </form>
    </div>
  );
}
