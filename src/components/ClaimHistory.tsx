import { fmtStamp } from '../lib/format';
import type { HistoryEntry, PublicHistoryEntry } from '../lib/types';

export const FIELD_LABEL: Record<string, string> = {
  name: 'name', email: 'email', position: 'position', chapter: 'chapter', mobile: 'mobile', messenger: 'Messenger link', reason: 'reason',
};
const fieldList = (keys: string[]) => keys.map((k) => FIELD_LABEL[k] ?? k).join(', ');

/** Public history on the invitation page: name/email values only, other fields by name. */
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
            </span>
            <span className="text-xs text-muted">{fmtStamp(h.at)}</span>
          </div>
          {h.action !== 'claimed' && <div className="text-xs text-muted">{h.action === 'edited' ? 'Edited' : 'Cancelled'} by: <span className="font-semibold text-ink">{h.by}</span></div>}
          {h.action === 'edited' && (
            <ul className="mt-1 space-y-0.5 text-xs text-muted">
              {h.name && <li>Name: {h.name.from} → <span className="text-ink">{h.name.to}</span></li>}
              {h.email && <li>Email: {h.email.from} → <span className="text-ink">{h.email.to}</span></li>}
              {h.fields.filter((f) => f !== 'name' && f !== 'email').length > 0 &&
                <li>Updated: {fieldList(h.fields.filter((f) => f !== 'name' && f !== 'email'))}</li>}
            </ul>)}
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
            <span className="font-semibold capitalize">
              {h.action}{showAttendee && h.attendee_name ? `: ${h.attendee_name}` : ''}
            </span>
            <span className="text-xs text-muted">{fmtStamp(h.created_at)}</span>
          </div>
          <div className="text-xs text-muted">{h.action === 'claimed' ? 'Claimed by' : h.action === 'edited' ? 'Edited by' : 'Cancelled by'}: <span className="text-ink">{h.actor_name}</span> (via invitation link)</div>
          {Object.keys(h.changes).length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs">
              {Object.entries(h.changes).map(([k, v]) => (
                <li key={k}><span className="text-muted">{FIELD_LABEL[k] ?? k}:</span>{' '}
                  {'from' in v && <><span className="text-muted line-through">{v.from || '(empty)'}</span> → </>}
                  <span>{v.to || '(empty)'}</span></li>))}
            </ul>)}
        </li>))}
    </ol>
  );
}
