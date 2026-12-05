import { useMemo, useState } from 'react';
import { REGIONS, shortRegion } from '../lib/regions';
import type { PublicChapter } from '../lib/types';

const OTHER = '__other';
const KEEP = '';

/**
 * Chapter picker for invitation forms. Submits `chapter_id` (a chapter from the admin's list)
 * or `chapter` (typed, when "Other" is chosen). With `keepLabel`, an empty choice means "keep current".
 */
/** Read-only chapter set by the admin for this invitation. */
export function LockedChapter({ id, name }: { id: string; name: string }) {
  return (
    <div>
      <div id={id} className="input flex items-center justify-between gap-3 opacity-90" aria-readonly="true">
        <span className="text-ivory">{name}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-teal" aria-hidden>
          <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>
      <p className="mt-1.5 text-xs text-muted">Set by JCI Davao for this invitation.</p>
    </div>
  );
}

export default function ChapterSelect({ id, chapters, defaultId, keepLabel, required = true, onPick }: {
  id: string; chapters: PublicChapter[]; defaultId?: string | null; keepLabel?: string; required?: boolean;
  /** Called with the chosen chapter, or null for "Other" / keep current. */
  onPick?: (c: PublicChapter | null) => void;
}) {
  const known = defaultId && chapters.some((c) => c.id === defaultId) ? defaultId : null;
  const [value, setValue] = useState<string>(known ?? (keepLabel ? KEEP : chapters.length ? '' : OTHER));
  const groups = useMemo(() => {
    const order = REGIONS.map(([c]) => c);
    const by = new Map<string, PublicChapter[]>();
    for (const c of chapters) by.set(c.region, [...(by.get(c.region) ?? []), c]);
    return [...by.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [chapters]);

  return (
    <div className="space-y-2">
      <select id={id} className="input" value={value} required={required && !keepLabel} onChange={(e) => { setValue(e.target.value); onPick?.(chapters.find((c) => c.id === e.target.value) ?? null); }}>
        {keepLabel ? <option value={KEEP}>{keepLabel}</option> : <option value="" disabled>Select your chapter</option>}
        {groups.map(([region, list]) => (
          <optgroup key={region} label={shortRegion(region)}>
            {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </optgroup>))}
        <option value={OTHER}>Other (not on the list)</option>
      </select>
      <input type="hidden" name="chapter_id" value={value !== OTHER && value !== KEEP ? value : ''} />
      {value === OTHER && (
        <input name="chapter" className="input" required={required} minLength={2} maxLength={160} placeholder="Type your chapter, e.g. JCI Lapu-Lapu" aria-label="Chapter name" />
      )}
    </div>
  );
}
