import { fmtStamp } from '../lib/format';
import { fmtClock, fmtDay } from '../lib/travel';
import type { HistoryAction, HistoryEntry, PublicHistoryEntry } from '../lib/types';

export const FIELD_LABEL: Record<string, string> = {
  name: 'name', email: 'email', position: 'position', chapter: 'chapter', mobile: 'mobile', messenger: 'Messenger link', reason: 'reason',
  direction: 'arrival / departure', airline: 'airline', flight_no: 'flight number', airport: 'airport', date: 'date', time: 'time',
  notes: 'notes', passengers: 'passengers', address: 'address', map_url: 'map link', check_in: 'check-in', check_out: 'check-out', guests: 'guests',
};
const fieldList = (keys: string[]) => keys.map((k) => FIELD_LABEL[k] ?? k).join(', ');

const TRAVEL_VERB: Partial<Record<HistoryAction, string>> = {
  flight_added: 'flight added', flight_edited: 'flight updated', flight_removed: 'flight removed',
  stay_added: 'accommodation added', stay_edited: 'accommodation updated', stay_removed: 'accommodation removed',
};
const isTravel = (a: HistoryAction) => a in TRAVEL_VERB;

/** Readable value for a history field (dates and times formatted). */
function show(key: string, v: unknown) {
  if (v === null || v === undefined || v === '') return '(empty)';
  const s = String(v);
  if (key === 'date' || key === 'check_in' || key === 'check_out') return fmtDay(s);
  if (key === 'time') return fmtClock(s);
  if (key === 'direction') return s === 'arrival' ? 'Arrival' : 'Departure';
  return s;
}

function Changes({ changes }: { changes: Record<string, Partial<{ from: unknown; to: unknown }>> }) {
  const entries = Object.entries(changes);
  if (entries.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs">
      {entries.map(([k, v]) => (
        <li key={k}><span className="text-muted">{FIELD_LABEL[k] ?? k}:</span>{' '}
          {'from' in v && <><span className="text-muted line-through">{show(k, v.from)}</span>{'to' in v && ' → '}</>}
          {'to' in v && <span>{show(k, v.to)}</span>}</li>))}
    </ul>
  );
}

/** Public history on the invitation page: claim edits show name/email values only; travel shows full values. */
export function PublicHistory({ entries }: { entries: PublicHistoryEntry[] }) {
  if (entries.length === 0) return <p className="px-5 py-4 text-sm text-muted">No activity yet.</p>;
  return (
    <ol className="divide-y divide-line text-sm">
      {entries.map((h, i) => (
        <li key={i} className="px-5 py-3">
          <div className="flex flex-wrap justify-between gap-2">
            <span>
              {h.action === 'claimed' && <><strong>{h.attendee}</strong> claimed a slot</>}
              {h.action === 'cancelled' && <><strong>{h.attendee}</strong>'s slot was cancelled</>}
              {h.action === 'edited' && <><strong>{h.attendee}</strong>'s details were edited</>}
              {isTravel(h.action) && <><strong>{h.attendee}</strong> {TRAVEL_VERB[h.action]}</>}
            </span>
            <span className="text-xs text-muted">{fmtStamp(h.at)}</span>
          </div>
          {h.action !== 'claimed' && (
            <div className="text-xs text-muted">{h.action === 'cancelled' ? 'Cancelled' : h.action.endsWith('added') ? 'Added' : h.action.endsWith('removed') ? 'Removed' : 'Edited'} by: <span className="font-semibold text-ink">{h.by}</span></div>)}
          {h.action === 'edited' && (
            <ul className="mt-1 space-y-0.5 text-xs text-muted">
              {h.name && <li>Name: {h.name.from} → <span className="text-ink">{h.name.to}</span></li>}
              {h.email && <li>Email: {h.email.from} → <span className="text-ink">{h.email.to}</span></li>}
              {h.fields.filter((f) => f !== 'name' && f !== 'email').length > 0 &&
                <li>Updated: {fieldList(h.fields.filter((f) => f !== 'name' && f !== 'email'))}</li>}
            </ul>)}
          {isTravel(h.action) && h.details && <Changes changes={h.details} />}
          {h.action === 'cancelled' && h.reason && <div className="mt-1 text-xs text-muted">Reason: {h.reason}</div>}
        </li>))}
    </ol>
  );
}

/** Admin history: full before/after values. */
export function AdminHistory({ entries, showAttendee = false }: { entries: HistoryEntry[]; showAttendee?: boolean }) {
  if (entries.length === 0) return <p className="text-sm text-muted">No history.</p>;
  return (
    <ol className="space-y-3 text-sm">
      {entries.map((h) => (
        <li key={h.id} className="border-l-2 border-line pl-3">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-semibold">
              {isTravel(h.action) ? `${h.attendee_name}: ${TRAVEL_VERB[h.action]}` : <span className="capitalize">{h.action}{showAttendee && h.attendee_name ? `: ${h.attendee_name}` : ''}</span>}
            </span>
            <span className="text-xs text-muted">{fmtStamp(h.created_at)}</span>
          </div>
          <div className="text-xs text-muted">By: <span className="text-ink">{h.actor_name}</span>{' '}
            {h.via === 'admin' ? <>(admin{h.admin_email ? ` · ${h.admin_email}` : ''})</> : '(via invitation link)'}</div>
          <Changes changes={h.changes} />
        </li>))}
    </ol>
  );
}
