import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { chapterOf, loadTravelData, type AdminFlight, type TravelData } from '../../lib/adminTravel';
import { inviteLink } from '../../lib/categories';
import { isTravelling } from '../../lib/regions';
import { supabase } from '../../lib/supabase';
import { fmtClock, fmtDay, mapsSearch, nights, trackUrl } from '../../lib/travel';
import type { Reservation } from '../../lib/types';

type Tab = 'arrival' | 'departure' | 'stays' | 'missing';

function PeopleCell({ people }: { people: Reservation[] }) {
  if (people.length === 0) return <span className="text-muted">No one assigned</span>;
  return (
    <ul className="space-y-0.5">
      {people.map((p) => <li key={p.id}><Link to={`/admin/reservations/${p.id}`} className="text-jci underline">{p.name}</Link> <span className="text-xs text-muted">· {p.position}{p.mobile ? ` · ${p.mobile}` : ''}</span></li>)}
    </ul>
  );
}

export default function Travel() {
  const [data, setData] = useState<TravelData | null>(null);
  const [tab, setTab] = useState<Tab>('arrival');
  const [chapter, setChapter] = useState('all');
  const load = useCallback(async () => setData(await loadTravelData()), []);
  useEffect(() => { void load(); }, [load]);

  const ctx = useMemo(() => {
    if (!data) return null;
    const invById = new Map(data.invitations.map((i) => [i.id, i]));
    const chName = new Map(data.chapters.map((c) => [c.id, c.name]));
    const inChapter = (people: Reservation[], invitationId: string) =>
      chapter === 'all' || people.some((p) => chapterOf(p, invById) === chapter) || invById.get(invitationId)?.chapter_id === chapter;
    const groupLabel = (invitationId: string) => { const i = invById.get(invitationId); return i ? (i.is_public ? `Public RSVP · ${i.group_name}` : i.group_name) : '—'; };
    return { invById, chName, inChapter, groupLabel };
  }, [data, chapter]);

  async function toggleMet(f: AdminFlight) {
    await supabase.from('travel_flights').update({ met_at: f.met_at ? null : new Date().toISOString() }).eq('id', f.id);
    void load();
  }

  if (!data || !ctx) return <p className="text-muted">Loading…</p>;

  const flights = (dir: 'arrival' | 'departure') => data.flights.filter((f) => f.direction === dir && ctx.inChapter(f.people, f.invitation_id));
  const stays = data.stays.filter((s) => ctx.inChapter(s.people, s.invitation_id));

  // Travelling attendees still missing details, grouped by invitation (so the committee can follow up with the contact).
  function status<T extends { people: Reservation[] }>(rows: T[], p: Reservation, complete: (row: T) => boolean) {
    const assigned = rows.filter((row) => row.people.some((person) => person.id === p.id));
    if (assigned.length === 0) return 'Not submitted';
    return assigned.every(complete) ? 'Submitted' : 'Incomplete';
  };
  const missing = data.invitations.filter((i) => i.status === 'active' && isTravelling(i.region)).map((i) => {
    const ppl = data.people.filter((p) => p.invitation_id === i.id && (chapter === 'all' || chapterOf(p, ctx.invById) === chapter));
    return { i, rows: ppl.map((p) => ({
      p,
      arrival: status(data.flights.filter((f) => f.direction === 'arrival'), p, (f) => Boolean(f.flight_no && f.flight_date)),
      departure: status(data.flights.filter((f) => f.direction === 'departure'), p, (f) => Boolean(f.flight_no && f.flight_date)),
      stay: status(data.stays, p, (s) => Boolean(s.name && s.address && s.check_in && s.check_out)),
    })).filter((r) => r.arrival !== 'Submitted' || r.departure !== 'Submitted' || r.stay !== 'Submitted') };
  }).filter((g) => g.rows.length > 0);
  const missingCount = missing.reduce((n, g) => n + g.rows.length, 0);

  const tabs: [Tab, string, number][] = [
    ['arrival', 'Arrivals', flights('arrival').length], ['departure', 'Departures', flights('departure').length],
    ['stays', 'Accommodation', stays.length], ['missing', 'Missing details', missingCount],
  ];

  const FlightTable = ({ dir }: { dir: 'arrival' | 'departure' }) => {
    const list = flights(dir);
    const days = [...new Set(list.map((f) => f.flight_date))];
    if (list.length === 0) return <p className="card text-sm text-muted">No {dir} flights yet.</p>;
    return (
      <div className="space-y-6">
        {days.map((d) => {
          const dayList = list.filter((f) => f.flight_date === d);
          const pax = dayList.reduce((n, f) => n + f.people.length, 0);
          return (
            <section key={d ?? 'no-date'} className="card overflow-x-auto !p-0">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="text-base">{d ? fmtDay(d) : 'Date not set'}</h2><span className="text-sm text-muted">{dayList.length} flight{dayList.length === 1 ? '' : 's'} · {pax} guest{pax === 1 ? '' : 's'}</span>
              </div>
              <table className="w-full">
                <thead className="border-b border-line"><tr>
                  <th className="th">Time</th><th className="th">Flight</th><th className="th">{dir === 'arrival' ? 'From' : 'To'}</th><th className="th">Guests</th><th className="th">Group</th>{dir === 'arrival' && <th className="th">Welcomed</th>}
                </tr></thead>
                <tbody className="divide-y divide-line">
                  {dayList.map((f) => (
                    <tr key={f.id} className={f.met_at ? 'bg-teal/5' : ''}>
                      <td className="td whitespace-nowrap font-semibold">{f.flight_time ? fmtClock(f.flight_time) : <span className="text-muted">TBA</span>}</td>
                      <td className="td whitespace-nowrap">{f.flight_no ? <a href={trackUrl(f.flight_no)} target="_blank" rel="noopener noreferrer" className="font-semibold text-jci underline">{f.flight_no}</a> : <span className="text-muted">Flight details</span>}
                        <div className="text-xs text-muted">{f.airline}</div></td>
                      <td className="td text-sm">{f.airport || '—'}{f.notes && <div className="text-xs italic text-muted">“{f.notes}”</div>}</td>
                      <td className="td text-sm"><PeopleCell people={f.people} /></td>
                      <td className="td text-sm"><Link to={`/admin/invitations/${f.invitation_id}`} className="text-jci underline">{ctx.groupLabel(f.invitation_id)}</Link>
                        {f.updated_by && <div className="text-xs text-muted">by {f.updated_by}</div>}</td>
                      {dir === 'arrival' && (
                        <td className="td"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={!!f.met_at} onChange={() => toggleMet(f)} />{f.met_at ? 'Yes' : 'No'}</label></td>)}
                    </tr>))}
                </tbody>
              </table>
            </section>);
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl">Travel</h1>
          <p className="text-sm text-muted">Flights and accommodation entered by travelling chapters on their invitation links. Track opens live flight status.</p></div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <select className="input !w-56" value={chapter} onChange={(e) => setChapter(e.target.value)} aria-label="Filter by chapter">
            <option value="all">All chapters</option>
            {data.chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn btn-ghost" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-md border border-line bg-surface p-1 print:hidden">
        {tabs.map(([k, l, n]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-navy text-white' : 'text-muted hover:text-ink'}`}>
            {l} <span className="opacity-70">({n})</span></button>))}
      </div>

      {tab === 'arrival' && <FlightTable dir="arrival" />}
      {tab === 'departure' && <FlightTable dir="departure" />}

      {tab === 'stays' && (stays.length === 0 ? <p className="card text-sm text-muted">No accommodation added yet.</p> : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full">
            <thead className="border-b border-line"><tr><th className="th">Place</th><th className="th">Dates</th><th className="th">Guests</th><th className="th">Group</th></tr></thead>
            <tbody className="divide-y divide-line">
              {stays.map((s) => { const n = nights(s.check_in, s.check_out); return (
                <tr key={s.id}>
                  <td className="td text-sm"><div className="font-semibold">{s.name || 'Accommodation details'}</div><div className="text-xs text-muted">{s.address || 'Address not set'}</div>
                    <a href={s.map_url || mapsSearch([s.name, s.address].filter(Boolean).join(', '))} target="_blank" rel="noopener noreferrer" className="text-xs text-jci underline">{s.accommodation_type} · {s.map_url ? 'Location pin' : 'Find on map'}</a>
                    {s.notes && <div className="text-xs italic text-muted">“{s.notes}”</div>}</td>
                  <td className="td whitespace-nowrap text-sm">{s.check_in ? fmtDay(s.check_in) : '—'} → {s.check_out ? fmtDay(s.check_out) : '—'}{n !== null && <div className="text-xs text-muted">{n} night{n === 1 ? '' : 's'}</div>}</td>
                  <td className="td text-sm"><PeopleCell people={s.people} /></td>
                  <td className="td text-sm"><Link to={`/admin/invitations/${s.invitation_id}`} className="text-jci underline">{ctx.groupLabel(s.invitation_id)}</Link>
                    {s.updated_by && <div className="text-xs text-muted">by {s.updated_by}</div>}</td>
                </tr>); })}
            </tbody>
          </table>
        </div>))}

      {tab === 'missing' && (missing.length === 0 ? <p className="card text-sm text-muted">Every travelling attendee has arrival, departure and accommodation details.</p> : (
        <div className="space-y-4">
          {missing.map(({ i, rows }) => (
            <section key={i.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><Link to={`/admin/invitations/${i.id}`} className="font-semibold text-jci underline">{i.group_name}</Link>
                  <div className="text-xs text-muted">{i.contact_name}{i.contact_email ? ` · ${i.contact_email}` : ''}</div></div>
                <button className="btn btn-ghost !px-3 !py-1.5 print:hidden" onClick={() => navigator.clipboard.writeText(inviteLink(i.short_code))}>Copy invitation link</button>
              </div>
              <ul className="mt-3 divide-y divide-line text-sm">
                {rows.map(({ p, arrival, departure, stay }) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span><Link to={`/admin/reservations/${p.id}`} className="text-jci underline">{p.name}</Link> <span className="text-xs text-muted">· {p.position}{p.mobile ? ` · ${p.mobile}` : ''}</span></span>
                    <span className="flex gap-1.5 text-xs">
                      {([['Arrival', arrival], ['Departure', departure], ['Stay', stay]] as const).map(([l, state]) => (
                        <span key={l} className={`badge ${state === 'Submitted' ? 'bg-teal/20 text-[#2c7d69]' : state === 'Incomplete' ? 'bg-orange/15 text-orange' : 'bg-line text-muted'}`}>{l}: {state}</span>))}
                    </span>
                  </li>))}
              </ul>
            </section>))}
        </div>))}
    </div>
  );
}
