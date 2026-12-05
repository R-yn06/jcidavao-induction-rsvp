import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CATEGORIES } from '../../lib/categories';
import { chapterDisplay, chapterKey } from '../../lib/chapters';
import { DAVAO_REGION, isTravelling, REGIONS, regionName } from '../../lib/regions';
import { supabase } from '../../lib/supabase';
import type { Chapter, Invitation } from '../../lib/types';

export function saveError(raw: string) {
  const over = raw.match(/over_capacity:(\d+)/);
  if (over) return `Not enough capacity. Only ${over[1]} seat(s) are available for this invitation.`;
  const below = raw.match(/slots_below_claimed:(\d+)/);
  if (below) return `${below[1]} slot(s) are already claimed. Slots cannot go below that.`;
  if (raw.includes('invalid_email')) return 'Contact email is not valid.';
  if (raw.includes('invalid_group')) return 'Enter a JCI Chapter, or an invitation name for groups that are not a chapter.';
  if (raw.includes('invalid_region')) return 'Choose a region.';
  if (raw.includes('invalid_chapter')) return 'Enter the chapter name, e.g. JCI Cebu.';
  return raw;
}

/** Categories where the invitation is usually for one chapter. */
const CHAPTER_CATEGORIES = new Set(['sister_chapter', 'visiting_chapter']);

/**
 * Create (no `inv`) or edit an invitation.
 * The JCI Chapter field suggests chapters from the tracker; a new name is added to the tracker on save.
 * Calls onSaved with the invitation id and a short message.
 */
export default function InvitationForm({ inv, onSaved, onCancel }: { inv?: Invitation; onSaved: (id: string, message: string) => void; onCancel?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapter, setChapter] = useState('');
  const [region, setRegion] = useState(inv?.region ?? DAVAO_REGION);
  const [regionTouched, setRegionTouched] = useState(Boolean(inv));
  const [category, setCategory] = useState<string>(inv?.category ?? 'visiting_chapter');
  const [group, setGroup] = useState(inv?.group_name ?? '');

  useEffect(() => {
    supabase.from('chapters').select('*').order('name').then(({ data }) => {
      const list = (data ?? []) as Chapter[];
      setChapters(list);
      const current = list.find((c) => c.id === inv?.chapter_id);
      if (current) {
        setChapter(current.name);
        if (inv && inv.group_name === current.name) setGroup('');   // name follows the chapter
      }
    });
  }, [inv]);

  const match = useMemo(() => {
    const k = chapterKey(chapter);
    return k ? chapters.find((c) => chapterKey(c.name) === k) ?? null : null;
  }, [chapter, chapters]);

  // Selecting or typing an existing chapter brings its region along (unless the admin already changed the region).
  useEffect(() => { if (match && !regionTouched) setRegion(match.region); }, [match, regionTouched]);

  const typed = chapterDisplay(chapter);
  const isNew = chapterKey(chapter) !== '' && !match;
  const regionChanges = match && match.region !== region;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('admin_save_invitation', {
      p_id: inv?.id ?? null, p_group: group, p_category: category,
      p_contact_name: String(f.get('contact_name')), p_contact_email: String(f.get('contact_email')),
      p_slots: Number(f.get('slots')), p_notes: String(f.get('notes')),
      p_chapter_name: chapter, p_region: region,
    });
    setBusy(false);
    if (err) { setError(saveError(err.message)); return; }
    const r = data as { id: string; chapter: string | null; chapter_created: boolean };
    onSaved(r.id, r.chapter_created ? `Saved. ${r.chapter} was added to the Chapters tracker.` : 'Saved.');
  }

  return (
    <form onSubmit={submit} className="card space-y-5">
      <h2 className="text-lg">{inv ? 'Edit invitation' : 'New invitation'}</h2>
      <datalist id="chapter-list">{chapters.map((c) => <option key={c.id} value={c.name} />)}</datalist>

      <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
        <div>
          <label className="label" htmlFor="chapter">JCI Chapter</label>
          <input id="chapter" className="input" list="chapter-list" maxLength={120} autoComplete="off" value={chapter}
            onChange={(e) => { setChapter(e.target.value); setRegionTouched(false); }}
            placeholder={chapters.length ? 'Start typing to pick a chapter, or type a new one' : 'e.g. JCI Cebu'}
            required={CHAPTER_CATEGORIES.has(category)} />
          <p className="mt-1.5 text-xs">
            {match ? <span className="text-[#2c7d69]">✓ In the Chapters tracker · {regionName(match.region)}</span>
              : isNew ? <span className="text-jci">New: “{typed}” will be added to the Chapters tracker.</span>
              : <span className="text-muted">Pre-filled for everyone claiming this link. Leave blank for groups that are not a chapter.</span>}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="region">Region</label>
          <select id="region" className="input" value={region} onChange={(e) => { setRegion(e.target.value); setRegionTouched(true); }}>
            {REGIONS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
          </select>
          <p className={`mt-1.5 text-xs ${isTravelling(region) ? 'text-jci' : 'text-muted'}`}>
            {isTravelling(region) ? 'Outside Davao Region: the link also asks for flights and accommodation.' : 'Davao Region: no travel details asked.'}
            {regionChanges && <span className="block text-orange">{match!.name} will be updated to this region in the tracker.</span>}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="category">Category</label>
          <select id="category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select></div>
        <div><label className="label" htmlFor="group">Invitation name <span className="font-normal text-muted">(optional)</span></label>
          <input id="group" className="input" maxLength={160} value={group} onChange={(e) => setGroup(e.target.value)}
            placeholder={typed || 'e.g. National Board'} required={!typed} />
          <p className="mt-1.5 text-xs text-muted">{typed ? `Leave blank to use “${match?.name ?? typed}”.` : 'Needed when there is no chapter.'}</p></div>
        <div><label className="label" htmlFor="contact_name">Contact person</label>
          <input id="contact_name" name="contact_name" className="input" maxLength={120} defaultValue={inv?.contact_name ?? ''} /></div>
        <div><label className="label" htmlFor="contact_email">Contact email</label>
          <input id="contact_email" name="contact_email" type="email" className="input" maxLength={200} defaultValue={inv?.contact_email ?? ''} placeholder="Where the link is sent" /></div>
        <div><label className="label" htmlFor="slots">Slots</label>
          <input id="slots" name="slots" type="number" min={1} max={1000} className="input" required defaultValue={inv?.slots ?? 5} /></div>
        <div><label className="label" htmlFor="notes">Notes <span className="font-normal text-muted">(admins only)</span></label>
          <input id="notes" name="notes" className="input" maxLength={1000} defaultValue={inv?.notes ?? ''} /></div>
      </div>
      <p className="text-xs text-muted">The full slot count is held from event capacity while the invitation is active.</p>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : inv ? 'Save changes' : 'Create invitation'}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
