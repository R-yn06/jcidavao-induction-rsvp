import { FormEvent, useMemo, useState, type ReactNode } from 'react';
import { TRAVEL } from '../../content/site';
import { getEditorName, saveEditorName } from '../../lib/editor';
import { fmtStamp } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { fmtClock, fmtDay, mapsSearch, nights, trackUrl } from '../../lib/travel';
import type { PublicClaimant, PublicFlight, PublicInvitation, PublicStay } from '../../lib/types';

type Direction = 'arrival' | 'departure';

export interface FlightInput { flight: string | null; direction: Direction; airline: string; flightNo: string; airport: string; date: string; time: string | null; notes: string; people: string[] }
export interface StayInput {
  stay: string | null; type: 'hotel' | 'airbnb' | 'other'; name: string; address: string;
  mapUrl: string; checkIn: string | null; checkOut: string | null; notes: string; people: string[];
}
/** How travel changes are saved: through an invitation link (guests) or as an admin. Each call returns an error message, or null. */
export interface TravelApi {
  admin: boolean;
  saveFlight(f: FlightInput, editor: string): Promise<string | null>;
  deleteFlight(id: string, editor: string): Promise<string | null>;
  saveStay(s: StayInput, editor: string): Promise<string | null>;
  deleteStay(id: string, editor: string): Promise<string | null>;
}
const err = (e: { message: string } | null) => (e ? e.message : null);

export function linkTravelApi(inviteId: string, code: string, shortCode?: string): TravelApi {
  return {
    admin: false,
    saveFlight: async (f, editor) => err((await supabase.rpc(shortCode ? 'save_invitation_flight_short' : 'save_invitation_flight', {
      ...(shortCode ? { p_short_code: shortCode } : { p_id: inviteId, p_code: code }),
      p_flight: f.flight, p_editor: editor, p_direction: f.direction, p_airline: f.airline, p_flight_no: f.flightNo,
      p_airport: f.airport, p_date: f.date, p_time: f.time, p_notes: f.notes, p_passengers: f.people })).error),
    deleteFlight: async (id, editor) => err((await supabase.rpc(shortCode ? 'delete_invitation_flight_short' : 'delete_invitation_flight', {
      ...(shortCode ? { p_short_code: shortCode } : { p_id: inviteId, p_code: code }), p_flight: id, p_editor: editor })).error),
    saveStay: async (x, editor) => err((await supabase.rpc(shortCode ? 'save_invitation_stay_short' : 'save_invitation_stay_typed', {
      ...(shortCode ? { p_short_code: shortCode } : { p_id: inviteId, p_code: code }),
      p_stay: x.stay, p_editor: editor, p_type: x.type, p_name: x.name, p_address: x.address, p_map_url: x.mapUrl,
      p_check_in: x.checkIn, p_check_out: x.checkOut, p_notes: x.notes, p_guests: x.people })).error),
    deleteStay: async (id, editor) => err((await supabase.rpc(shortCode ? 'delete_invitation_stay_short' : 'delete_invitation_stay', {
      ...(shortCode ? { p_short_code: shortCode } : { p_id: inviteId, p_code: code }), p_stay: id, p_editor: editor })).error),
  };
}

export function adminTravelApi(invitationId: string): TravelApi {
  return {
    admin: true,
    saveFlight: async (f) => err((await supabase.rpc('admin_save_flight', {
      p_invitation: invitationId, p_flight: f.flight, p_direction: f.direction, p_airline: f.airline, p_flight_no: f.flightNo,
      p_airport: f.airport, p_date: f.date, p_time: f.time, p_notes: f.notes, p_passengers: f.people })).error),
    deleteFlight: async (id) => err((await supabase.rpc('admin_delete_flight', { p_invitation: invitationId, p_flight: id })).error),
    saveStay: async (x) => err((await supabase.rpc('admin_save_stay_typed', {
      p_invitation: invitationId, p_stay: x.stay, p_type: x.type, p_name: x.name, p_address: x.address, p_map_url: x.mapUrl,
      p_check_in: x.checkIn, p_check_out: x.checkOut, p_notes: x.notes, p_guests: x.people })).error),
    deleteStay: async (id) => err((await supabase.rpc('admin_delete_stay', { p_invitation: invitationId, p_stay: id })).error),
  };
}
type Editing = { kind: 'flight'; direction: Direction; flight?: PublicFlight } | { kind: 'stay'; stay?: PublicStay } | null;

const SUB = 'font-label text-[0.62rem] font-semibold uppercase tracking-[0.28em] text-teal';

/** People list shown on each flight and stay: name, position, email. */
function People({ ids, claimants }: { ids: string[]; claimants: PublicClaimant[] }) {
  const people = ids.map((id) => claimants.find((c) => c.id === id)).filter(Boolean) as PublicClaimant[];
  if (people.length === 0) return <p className="mt-3 text-xs text-muted">No attendees assigned yet.</p>;
  return (
    <ul className="mt-4 divide-y divide-line/70 rounded-lg border border-line/70 bg-night/30 text-sm">
      {people.map((p) => (
        <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2">
          <span><span className="text-ivory">{p.name}</span> <span className="text-muted">· {p.position}</span></span>
          <span className="text-xs text-muted">{p.email}</span>
        </li>))}
    </ul>
  );
}

/** Checkbox list of attendees on this invitation. */
function PeoplePicker({ claimants, selected, setSelected, label }: {
  claimants: PublicClaimant[]; selected: Set<string>; setSelected: (s: Set<string>) => void; label: string;
}) {
  const all = selected.size === claimants.length;
  return (
    <fieldset>
      <div className="flex items-center justify-between">
        <legend className="label !mb-0">{label}</legend>
        <button type="button" className="text-xs text-teal underline" onClick={() => setSelected(new Set(all ? [] : claimants.map((c) => c.id)))}>
          {all ? 'Clear all' : 'Select all'}</button>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {claimants.map((c) => {
          const on = selected.has(c.id);
          return (
            <label key={c.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${on ? 'border-teal/60 bg-teal/10' : 'border-line hover:border-ivory/30'}`}>
              <input type="checkbox" className="mt-1 h-4 w-4 accent-teal" checked={on}
                onChange={() => { const n = new Set(selected); if (on) n.delete(c.id); else n.add(c.id); setSelected(n); }} />
              <span className="min-w-0"><span className="block text-ivory">{c.name}</span>
                <span className="block truncate text-xs text-muted">{c.position} · {c.email}</span></span>
            </label>);
        })}
      </div>
    </fieldset>
  );
}

function EditorField({ id, admin }: { id: string; admin: boolean }) {
  if (admin) return <p className="text-xs text-muted">Saved as <span className="text-ivory">JCI Davao</span>; your admin email is recorded in the admin history.</p>;
  return (
    <div>
      <label className="label" htmlFor={id}>Your name <span className="font-normal normal-case tracking-normal text-muted">(shown in the history)</span></label>
      <input id={id} name="editor" className="input" required minLength={2} maxLength={120} defaultValue={getEditorName()} autoComplete="name" />
    </div>
  );
}

/** Default selection for a new entry: everyone not yet covered, otherwise everyone. */
function uncovered(claimants: PublicClaimant[], covered: Set<string>) {
  const rest = claimants.filter((c) => !covered.has(c.id)).map((c) => c.id);
  return new Set(rest.length ? rest : claimants.map((c) => c.id));
}

function FlightForm({ api, direction, flight, claimants, covered, minDate, onDone, onCancel, errorText }: {
  api: TravelApi; direction: Direction; flight?: PublicFlight; claimants: PublicClaimant[]; covered: Set<string>;
  minDate: string; onDone: (msg: string) => void; onCancel: () => void; errorText: (raw: string) => string;
}) {
  const [people, setPeople] = useState<Set<string>>(() => (flight ? new Set(flight.people) : uncovered(claimants, covered)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const arrival = direction === 'arrival';
  const fid = flight?.id ?? `new-${direction}`;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (people.size === 0) { setError('Choose at least one attendee on this flight.'); return; }
    const editor = String(f.get('editor') ?? '').trim();
    if (!api.admin) saveEditorName(editor);
    setBusy(true); setError('');
    const msg = await api.saveFlight({
      flight: flight?.id ?? null, direction, airline: String(f.get('airline')), flightNo: String(f.get('flight_no')),
      airport: String(f.get('airport')), date: String(f.get('date')), time: String(f.get('time')) || null, notes: String(f.get('notes')), people: [...people],
    }, editor);
    setBusy(false);
    if (msg) { setError(errorText(msg)); return; }
    onDone(flight ? 'Flight updated. Thank you!' : `${arrival ? 'Arrival' : 'Departure'} flight saved. Thank you!`);
  }

  return (
    <form onSubmit={submit} className="card deco-frame mt-4 space-y-5 !p-6">
      <p className="eyebrow">{flight ? 'Edit' : 'Add'} {arrival ? 'arrival' : 'departure'} flight</p>
      <EditorField id={`ed-${fid}`} admin={api.admin} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor={`al-${fid}`}>Airline</label>
          <input id={`al-${fid}`} name="airline" className="input" list="airlines" maxLength={80} defaultValue={flight?.airline ?? ''} placeholder="e.g. Philippine Airlines" /></div>
        <div><label className="label" htmlFor={`no-${fid}`}>Flight number</label>
          <input id={`no-${fid}`} name="flight_no" className="input uppercase" required maxLength={12} defaultValue={flight?.flight_no ?? ''} placeholder="e.g. PR 2813" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`ap-${fid}`}>{arrival ? 'Flying from' : 'Flying to'}</label>
          <input id={`ap-${fid}`} name="airport" className="input" list="airports" maxLength={80} defaultValue={flight?.airport ?? ''} placeholder="e.g. Manila (MNL)" />
          <p className="mt-1.5 text-xs text-muted">{arrival ? `Landing at ${TRAVEL.airport}.` : `Departing from ${TRAVEL.airport}.`}</p></div>
        <div><label className="label" htmlFor={`dt-${fid}`}>{arrival ? 'Arrival date' : 'Departure date'}</label>
          <input id={`dt-${fid}`} name="date" type="date" className="input" required min={minDate} defaultValue={flight?.date ?? ''} /></div>
        <div><label className="label" htmlFor={`tm-${fid}`}>{arrival ? 'Arrival time' : 'Departure time'} <span className="font-normal normal-case tracking-normal text-muted">(local)</span></label>
          <input id={`tm-${fid}`} name="time" type="time" className="input" defaultValue={flight?.time ?? ''} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`nt-${fid}`}>Notes <span className="font-normal normal-case tracking-normal text-muted">(optional)</span></label>
          <input id={`nt-${fid}`} name="notes" className="input" maxLength={300} defaultValue={flight?.notes ?? ''} placeholder={arrival ? 'e.g. needs airport pickup, bringing extra luggage' : 'e.g. needs a ride to the airport'} /></div>
      </div>
      <PeoplePicker claimants={claimants} selected={people} setSelected={setPeople} label="Who is on this flight" />
      {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save flight'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

function StayForm({ api, stay, claimants, covered, minDate, onDone, onCancel, errorText }: {
  api: TravelApi; stay?: PublicStay; claimants: PublicClaimant[]; covered: Set<string>; minDate: string;
  onDone: (msg: string) => void; onCancel: () => void; errorText: (raw: string) => string;
}) {
  const [people, setPeople] = useState<Set<string>>(() => (stay ? new Set(stay.people) : uncovered(claimants, covered)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sid = stay?.id ?? 'new-stay';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (people.size === 0) { setError('Choose at least one attendee staying here.'); return; }
    const editor = String(f.get('editor') ?? '').trim();
    if (!api.admin) saveEditorName(editor);
    setBusy(true); setError('');
    const msg = await api.saveStay({
      stay: stay?.id ?? null, type: String(f.get('type')) as StayInput['type'],
      name: String(f.get('name')), address: String(f.get('address')), mapUrl: String(f.get('map_url')),
      checkIn: String(f.get('check_in')) || null, checkOut: String(f.get('check_out')) || null, notes: String(f.get('notes')), people: [...people],
    }, editor);
    setBusy(false);
    if (msg) { setError(errorText(msg)); return; }
    onDone(stay ? 'Accommodation updated. Thank you!' : 'Accommodation saved. Thank you!');
  }

  return (
    <form onSubmit={submit} className="card deco-frame mt-4 space-y-5 !p-6">
      <p className="eyebrow">{stay ? 'Edit' : 'Add'} accommodation</p>
      <EditorField id={`ed-${sid}`} admin={api.admin} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor={`st-${sid}`}>Accommodation type</label>
          <select id={`st-${sid}`} name="type" className="input" defaultValue={stay?.accommodation_type ?? 'other'}>
            <option value="hotel">Hotel</option><option value="airbnb">Airbnb</option><option value="other">Other</option>
          </select></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`sn-${sid}`}>Hotel or place of stay</label>
          <input id={`sn-${sid}`} name="name" className="input" required minLength={2} maxLength={160} defaultValue={stay?.name ?? ''} placeholder="e.g. Marco Polo Davao, or a relative's home" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`sa-${sid}`}>Address</label>
          <input id={`sa-${sid}`} name="address" className="input" required minLength={3} maxLength={300} defaultValue={stay?.address ?? ''} placeholder="Street, barangay, city" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`sm-${sid}`}>Location pin <span className="font-normal normal-case tracking-normal text-muted">(optional Google Maps link)</span></label>
          <input id={`sm-${sid}`} name="map_url" type="url" className="input" maxLength={500} defaultValue={stay?.map_url ?? ''} placeholder="https://maps.app.goo.gl/…" />
          <p className="mt-1.5 text-xs text-muted">In Google Maps, tap the place, then Share, and paste the link here.</p></div>
        <div><label className="label" htmlFor={`ci-${sid}`}>Check-in</label>
          <input id={`ci-${sid}`} name="check_in" type="date" className="input" min={minDate} defaultValue={stay?.check_in ?? ''} /></div>
        <div><label className="label" htmlFor={`co-${sid}`}>Check-out</label>
          <input id={`co-${sid}`} name="check_out" type="date" className="input" min={minDate} defaultValue={stay?.check_out ?? ''} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`sx-${sid}`}>Notes <span className="font-normal normal-case tracking-normal text-muted">(optional)</span></label>
          <input id={`sx-${sid}`} name="notes" className="input" maxLength={300} defaultValue={stay?.notes ?? ''} placeholder="e.g. room under the name of…" /></div>
      </div>
      <PeoplePicker claimants={claimants} selected={people} setSelected={setPeople} label="Who is staying here" />
      {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save accommodation'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

function Updated({ by, at }: { by: string | null; at: string }) {
  return by ? <p className="mt-3 text-xs text-muted">Updated by <span className="text-ivory/80">{by}</span> · {fmtStamp(at)}</p> : null;
}

function FlightCard({ f, claimants, onEdit, onRemove, open }: { f: PublicFlight; claimants: PublicClaimant[]; onEdit: () => void; onRemove: () => void; open: boolean }) {
  const arrival = f.direction === 'arrival';
  return (
    <article className="card !p-5 sm:!p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={SUB}>{arrival ? 'Arrival' : 'Departure'}{f.airline ? ` · ${f.airline}` : ''}</p>
          <h4 className="mt-2 font-display text-2xl font-light tracking-[0.12em] text-ivory">{f.flight_no || 'Flight details'}</h4>
          <p className="mt-1 text-sm text-ivory/80">{arrival ? `${f.airport || 'Origin not set'} → Davao (DVO)` : `Davao (DVO) → ${f.airport || 'Destination not set'}`}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-base text-ivory">{f.date ? fmtDay(f.date) : 'Date not set'}</p>
          <p className="text-sm text-muted">{f.time ? fmtClock(f.time) : 'Time not set'}</p>
        </div>
      </div>
      {f.notes && <p className="mt-3 text-sm italic text-ivory/70">“{f.notes}”</p>}
      <People ids={f.people} claimants={claimants} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Updated by={f.updated_by} at={f.updated_at} />
        {open && (
          <div className="flex gap-2">
            {f.flight_no && <a href={trackUrl(f.flight_no)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !px-3 !py-1.5">Track</a>}
            <button className="btn btn-ghost !px-3 !py-1.5" onClick={onEdit}>Edit</button>
            <button className="btn btn-danger !px-3 !py-1.5" onClick={onRemove}>Remove</button>
          </div>)}
      </div>
    </article>
  );
}

function StayCard({ s, claimants, onEdit, onRemove, open }: { s: PublicStay; claimants: PublicClaimant[]; onEdit: () => void; onRemove: () => void; open: boolean }) {
  const n = nights(s.check_in, s.check_out);
  return (
    <article className="card !p-5 sm:!p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={SUB}>Accommodation</p>
          <p className={SUB}>{s.accommodation_type === 'airbnb' ? 'Airbnb' : s.accommodation_type === 'hotel' ? 'Hotel' : 'Other accommodation'}</p>
          <h4 className="mt-2 font-display text-xl text-ivory">{s.name || 'Accommodation details'}</h4>
          {s.address && <p className="mt-1 text-sm text-ivory/75">{s.address}</p>}
          {(s.map_url || s.name || s.address) && <a href={s.map_url || mapsSearch([s.name, s.address].filter(Boolean).join(', '))} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-teal underline">
            {s.map_url ? 'Open location pin' : 'Find on Google Maps'}</a>}
        </div>
        <div className="text-right text-sm">
          {s.check_in || s.check_out ? (<>
            <p className="text-ivory">{s.check_in ? fmtDay(s.check_in) : '—'} → {s.check_out ? fmtDay(s.check_out) : '—'}</p>
            {n !== null && <p className="text-muted">{n} night{n === 1 ? '' : 's'}</p>}
          </>) : <p className="text-muted">Dates not set</p>}
        </div>
      </div>
      {s.notes && <p className="mt-3 text-sm italic text-ivory/70">“{s.notes}”</p>}
      <People ids={s.people} claimants={claimants} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Updated by={s.updated_by} at={s.updated_at} />
        {open && (
          <div className="flex gap-2">
            <button className="btn btn-ghost !px-3 !py-1.5" onClick={onEdit}>Edit</button>
            <button className="btn btn-danger !px-3 !py-1.5" onClick={onRemove}>Remove</button>
          </div>)}
      </div>
    </article>
  );
}

function Section({ title, hint, children, addLabel, onAdd, canAdd }: {
  title: string; hint: string; children: ReactNode; addLabel: string; onAdd: () => void; canAdd: boolean;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="text-lg font-light uppercase tracking-[0.18em] text-ivory">{title}</h3><p className="mt-1 text-sm text-muted">{hint}</p></div>
        {canAdd && <button className="btn btn-ghost !py-2" onClick={onAdd}>+ {addLabel}</button>}
      </div>
      {children}
    </section>
  );
}

function Coverage({ label, covered, total }: { label: string; covered: number; total: number }) {
  const done = total > 0 && covered >= total;
  return (
    <div className={`rounded-xl border px-4 py-3 text-center ${done ? 'border-teal/50 bg-teal/10' : 'border-line'}`}>
      <p className={SUB}>{label}</p>
      <p className="mt-1 font-display text-xl font-light text-ivory">{Math.min(covered, total)} <span className="text-sm text-muted">of {total}</span></p>
    </div>
  );
}

/** Travel and accommodation for invitations from outside Davao Region. */
export default function Travel({ inv, api, onChanged, errorText }: {
  inv: PublicInvitation; api: TravelApi; onChanged: () => void; errorText: (raw: string) => string;
}) {
  const [editing, setEditing] = useState<Editing>(null);
  const [notice, setNotice] = useState('');
  const open = api.admin || inv.status === 'active';
  const claimants = inv.claimants;
  const arrivals = inv.flights.filter((f) => f.direction === 'arrival');
  const departures = inv.flights.filter((f) => f.direction === 'departure');
  const cover = useMemo(() => ({
    arrival: new Set(arrivals.flatMap((f) => f.people)),
    departure: new Set(departures.flatMap((f) => f.people)),
    stay: new Set(inv.stays.flatMap((s) => s.people)),
  }), [arrivals, departures, inv.stays]);
  const minDate = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  function done(msg: string) { setEditing(null); setNotice(msg); onChanged(); }

  async function remove(kind: 'flight' | 'stay', id: string, label: string) {
    let editor = 'admin';
    if (api.admin) {
      if (!window.confirm(`Remove ${label}?`)) return;
    } else {
      const typed = window.prompt(`Remove ${label}? Enter your name for the history:`, getEditorName());
      if (!typed || typed.trim().length < 2) return;
      editor = typed.trim();
      saveEditorName(editor);
    }
    const msg = kind === 'flight' ? await api.deleteFlight(id, editor) : await api.deleteStay(id, editor);
    if (msg) { setNotice(errorText(msg)); return; }
    done(`${label} removed.`);
  }

  const shared = { api, claimants, minDate, errorText, onDone: done, onCancel: () => setEditing(null) };
  const canAdd = open && claimants.length > 0;

  return (
    <div id="travel" className="card deco-frame scroll-mt-24 space-y-10 !p-6 sm:!p-10">
      <datalist id="airlines">{TRAVEL.airlines.map((a) => <option key={a} value={a} />)}</datalist>
      <datalist id="airports">{TRAVEL.airports.map((a) => <option key={a} value={a} />)}</datalist>

      {api.admin ? (
        <div className="text-center">
          <p className="eyebrow">Travel &amp; stay · admin</p>
          <h2 className="mt-4 text-xl font-extralight uppercase tracking-[0.18em] text-ivory sm:text-2xl">Flights and accommodation</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted">
            This is what guests see on their page. Your changes show as “JCI Davao” in their history.
          </p>
        </div>
      ) : (
        <div className="text-center">
          <p className="eyebrow">Travel &amp; stay</p>
          <h2 className="mt-4 text-2xl font-extralight uppercase tracking-[0.18em] text-ivory sm:text-3xl">Your journey to Davao</h2>
          <p className="mx-auto mt-5 max-w-xl font-serif text-xl italic leading-snug text-ivory/85">{TRAVEL.welcome}</p>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted">
            Add your flights and where you will stay. One entry can cover everyone on the same flight or at the same hotel; add more if your group is split.
            Anyone with this link can update these details at any time.
          </p>
        </div>
      )}

      {claimants.length === 0 ? (
        <p className="text-center text-sm text-muted">{api.admin ? 'No active attendees on this invitation yet, so there is no one to assign to a flight or stay.' : 'Claim your slots first. Flights and accommodation can then be added here for each attendee.'}</p>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <Coverage label="Arrivals" covered={cover.arrival.size} total={claimants.length} />
          <Coverage label="Departures" covered={cover.departure.size} total={claimants.length} />
          <Coverage label="Stay" covered={cover.stay.size} total={claimants.length} />
        </div>
      )}
      {notice && <p className="rounded-lg border border-teal/40 bg-teal/10 px-4 py-3 text-sm text-ivory" role="status">{notice}</p>}

      {(['arrival', 'departure'] as Direction[]).map((dir) => {
        const list = dir === 'arrival' ? arrivals : departures;
        const adding = editing?.kind === 'flight' && editing.direction === dir && !editing.flight;
        return (
          <Section key={dir} title={dir === 'arrival' ? 'Arrival flights' : 'Departure flights'}
            hint={dir === 'arrival' ? `Flights landing at ${TRAVEL.airport}.` : 'Flights leaving Davao after the event.'}
            addLabel={dir === 'arrival' ? 'Add arrival flight' : 'Add departure flight'} canAdd={canAdd && !adding}
            onAdd={() => { setNotice(''); setEditing({ kind: 'flight', direction: dir }); }}>
            {list.length === 0 && !adding && <p className="text-sm italic text-muted">No {dir} flights yet.</p>}
            {list.map((f) => editing?.kind === 'flight' && editing.flight?.id === f.id
              ? <FlightForm key={f.id} {...shared} direction={dir} flight={f} covered={cover[dir]} />
              : <FlightCard key={f.id} f={f} claimants={claimants} open={open}
                  onEdit={() => { setNotice(''); setEditing({ kind: 'flight', direction: dir, flight: f }); }}
                  onRemove={() => remove('flight', f.id, `${dir === 'arrival' ? 'Arrival' : 'Departure'} ${f.flight_no ?? 'flight details'}`)} />)}
            {adding && <FlightForm {...shared} direction={dir} covered={cover[dir]} />}
          </Section>);
      })}

      <Section title="Accommodation" hint="Where your group will stay in Davao." addLabel="Add accommodation"
        canAdd={canAdd && !(editing?.kind === 'stay' && !editing.stay)} onAdd={() => { setNotice(''); setEditing({ kind: 'stay' }); }}>
        {inv.stays.length === 0 && !(editing?.kind === 'stay' && !editing.stay) && <p className="text-sm italic text-muted">No accommodation added yet.</p>}
        {inv.stays.map((s) => editing?.kind === 'stay' && editing.stay?.id === s.id
          ? <StayForm key={s.id} {...shared} stay={s} covered={cover.stay} />
          : <StayCard key={s.id} s={s} claimants={claimants} open={open}
              onEdit={() => { setNotice(''); setEditing({ kind: 'stay', stay: s }); }}
              onRemove={() => remove('stay', s.id, s.name || 'Accommodation')} />)}
        {editing?.kind === 'stay' && !editing.stay && <StayForm {...shared} covered={cover.stay} />}
      </Section>

      {!api.admin && TRAVEL.contact && <p className="border-t border-line pt-6 text-center text-sm text-muted">Need help with your trip? {TRAVEL.contact}</p>}
    </div>
  );
}

/** Per-attendee travel status for the claimants list. */
export type TravelStatus = 'not_submitted' | 'incomplete' | 'submitted';
export function travelStatus(inv: PublicInvitation, id: string) {
  const flights = (direction: Direction): TravelStatus => {
    const rows = inv.flights.filter((f) => f.direction === direction && f.people.includes(id));
    if (rows.length === 0) return 'not_submitted';
    return rows.every((f) => Boolean(f.flight_no && f.date)) ? 'submitted' : 'incomplete';
  };
  const stays = inv.stays.filter((s) => s.people.includes(id));
  const stay: TravelStatus = stays.length === 0 ? 'not_submitted'
    : stays.every((s) => Boolean(s.name && s.address && s.check_in && s.check_out)) ? 'submitted' : 'incomplete';
  return {
    arrival: flights('arrival'),
    departure: flights('departure'),
    stay,
  };
}
