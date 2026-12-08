import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { chapterOf, loadTravelData, type TravelData } from '../../lib/adminTravel';
import { chapterDisplay, chapterKey } from '../../lib/chapters';
import { DAVAO_REGION, isTravelling, REGIONS, regionLabel, shortRegion } from '../../lib/regions';
import { supabase } from '../../lib/supabase';
import { fmtClock, fmtDay } from '../../lib/travel';
import type { Chapter } from '../../lib/types';

function dbError(msg: string) {
  if (msg.includes('chapters_name_key')) return 'A chapter with that name already exists.';
  if (msg.includes('chapters_name_check') || msg.includes('chapters_name_real')) return 'Enter a chapter name, e.g. JCI Cebu.';
  return msg;
}

function RegionSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {REGIONS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
    </select>
  );
}

function AddChapters({ existing, onAdded }: { existing: Chapter[]; onAdded: () => void }) {
  const [bulk, setBulk] = useState(false);
  const [region, setRegion] = useState(DAVAO_REGION);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [single, setSingle] = useState('');
  const singleMatch = existing.find((c) => chapterKey(c.name) === chapterKey(single) && chapterKey(single));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const names = bulk
      ? String(f.get('names')).split('\n').map((n) => n.trim()).filter(Boolean)
      : [String(f.get('name')).trim()];
    // Skip names already in the tracker, and repeats within the pasted list.
    const known = new Set(existing.map((c) => chapterKey(c.name)));
    const skipped: string[] = [];
    const fresh = names.filter((n) => { const k = chapterKey(n); if (!k || known.has(k)) { if (k) skipped.push(chapterDisplay(n)); return false; } known.add(k); return true; });
    if (fresh.length === 0) { setMsg(`Already in the tracker: ${skipped.join(', ')}.`); return; }
    setBusy(true); setMsg('');
    const rows = fresh.map((name) => ({ name, region, city: bulk ? null : (String(f.get('city')).trim() || null) }));
    // Insert one by one so a duplicate does not block the rest.
    const failed: string[] = [];
    for (const row of rows) {
      const { error } = await supabase.from('chapters').insert(row);
      if (error) failed.push(`${row.name} (${dbError(error.message)})`);
    }
    setBusy(false);
    const ok = rows.length - failed.length;
    setMsg([ok ? `Added ${ok} chapter${ok === 1 ? '' : 's'}.` : '', skipped.length ? `Already in the tracker: ${skipped.join(', ')}.` : '',
      failed.length ? `Not added: ${failed.join('; ')}.` : ''].filter(Boolean).join(' '));
    if (ok) { form.reset(); setSingle(''); onAdded(); }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">Add {bulk ? 'several chapters' : 'a chapter'}</h2>
        <button type="button" className="text-sm text-jci underline" onClick={() => setBulk((b) => !b)}>{bulk ? 'Add one at a time' : 'Paste a list instead'}</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {bulk ? (
          <div className="sm:col-span-2"><label className="label" htmlFor="names">Chapter names, one per line</label>
            <textarea id="names" name="names" rows={5} className="input" required placeholder={'JCI Cebu\nJCI Mandaue\nJCI Lapu-Lapu'} /></div>
        ) : (<>
          <div><label className="label" htmlFor="name">Chapter name</label>
            <input id="name" name="name" className="input" required minLength={2} maxLength={120} placeholder="e.g. JCI Cebu" value={single} onChange={(e) => setSingle(e.target.value)} />
            {single.trim() && <p className={`mt-1 text-xs ${singleMatch ? 'text-orange' : 'text-muted'}`}>{singleMatch ? `Already in the tracker as ${singleMatch.name}.` : `Will be saved as ${chapterDisplay(single)}.`}</p>}</div>
          <div><label className="label" htmlFor="city">City <span className="font-normal text-muted">(optional)</span></label>
            <input id="city" name="city" className="input" maxLength={80} placeholder="e.g. Cebu City" /></div>
        </>)}
        <div><label className="label" htmlFor="add-region">Region</label><RegionSelect id="add-region" value={region} onChange={setRegion} />
          <p className="mt-1 text-xs text-muted">{isTravelling(region) ? 'Travelling chapter' : 'Local (Davao Region)'}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Adding…' : bulk ? 'Add chapters' : 'Add chapter'}</button>
        {msg && <span className="text-sm text-muted" role="status">{msg}</span>}
      </div>
    </form>
  );
}

function EditRow({ c, onDone }: { c: Chapter; onDone: (msg?: string) => void }) {
  const [region, setRegion] = useState(c.region);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    const { error: err } = await supabase.from('chapters').update({
      name: String(f.get('name')).trim(), city: String(f.get('city')).trim() || null, region, notes: String(f.get('notes')).trim() || null,
    }).eq('id', c.id);
    setBusy(false);
    if (err) setError(dbError(err.message)); else onDone('Chapter saved.');
  }
  return (
    <tr><td className="td" colSpan={6}>
      <form onSubmit={submit} className="grid gap-3 rounded-lg bg-mist p-3 sm:grid-cols-[1fr_1fr_1.2fr_1fr_auto] sm:items-end">
        <div><label className="label" htmlFor={`n-${c.id}`}>Name</label><input id={`n-${c.id}`} name="name" className="input" required minLength={2} maxLength={120} defaultValue={c.name} /></div>
        <div><label className="label" htmlFor={`c-${c.id}`}>City</label><input id={`c-${c.id}`} name="city" className="input" maxLength={80} defaultValue={c.city ?? ''} /></div>
        <div><label className="label" htmlFor={`r-${c.id}`}>Region</label><RegionSelect id={`r-${c.id}`} value={region} onChange={setRegion} /></div>
        <div><label className="label" htmlFor={`x-${c.id}`}>Notes</label><input id={`x-${c.id}`} name="notes" className="input" maxLength={500} defaultValue={c.notes ?? ''} /></div>
        <div className="flex gap-2"><button className="btn btn-primary" disabled={busy}>Save</button><button type="button" className="btn btn-ghost" onClick={() => onDone()}>Cancel</button></div>
        {error && <p className="text-sm text-red-700 sm:col-span-5" role="alert">{error}</p>}
      </form>
    </td></tr>
  );
}

export default function Chapters() {
  const [data, setData] = useState<TravelData | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState('all');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => setData(await loadTravelData()), []);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const invById = new Map(data.invitations.map((i) => [i.id, i]));
    const today = new Date().toISOString().slice(0, 10);
    return data.chapters.map((c) => {
      const invites = data.invitations.filter((i) => i.chapter_id === c.id && i.status === 'active' && !i.is_public);
      const people = data.people.filter((p) => chapterOf(p, invById) === c.id);
      const ids = new Set(people.map((p) => p.id));
      const travellers = people.filter((p) => p.invitation_id && isTravelling(invById.get(p.invitation_id)?.region));
      const arrivals = data.flights.filter((f) => f.direction === 'arrival' && f.people.some((p) => ids.has(p.id)));
      const withArrival = new Set(arrivals.flatMap((f) => f.people.map((p) => p.id)).filter((id) => ids.has(id)));
      const withStay = new Set(data.stays.flatMap((s) => s.people.map((p) => p.id)).filter((id) => ids.has(id)));
      const datedArrivals = arrivals.filter((f) => f.flight_date);
      const next = datedArrivals.find((f) => (f.flight_date ?? '') >= today) ?? datedArrivals[datedArrivals.length - 1];
      return {
        c, invites: invites.length, slots: invites.reduce((n, i) => n + i.slots, 0), people: people.length,
        approved: people.filter((p) => p.status === 'approved').length, travellers: travellers.length,
        withArrival: travellers.filter((p) => withArrival.has(p.id)).length, withStay: travellers.filter((p) => withStay.has(p.id)).length,
        next,
      };
    });
  }, [data]);

  const shown = rows.filter((r) => (regionFilter === 'all' || r.c.region === regionFilter)
    && (!q.trim() || `${r.c.name} ${r.c.city ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())));
  const byRegion = useMemo(() => {
    const m = new Map<string, { chapters: number; people: number }>();
    for (const r of rows) { const v = m.get(r.c.region) ?? { chapters: 0, people: 0 }; v.chapters++; v.people += r.people; m.set(r.c.region, v); }
    return REGIONS.filter(([c]) => m.has(c)).map(([c]) => ({ code: c, ...m.get(c)! }));
  }, [rows]);

  async function remove(c: Chapter) {
    if (!window.confirm(`Delete ${c.name}? Invitations and attendees keep their chapter name, but are no longer linked to this chapter.`)) return;
    const { error } = await supabase.from('chapters').delete().eq('id', c.id);
    setMsg(error ? error.message : `${c.name} deleted.`);
    void load();
  }

  if (!data) return <p className="text-muted">Loading…</p>;
  const travelling = rows.filter((r) => isTravelling(r.c.region)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl">Chapters</h1>
          <p className="text-sm text-muted">{rows.length} chapters across {byRegion.length} regions · {travelling} travelling to Davao. Chapters here appear in the invitation link dropdown.</p></div>
        <Link to="/admin/travel" className="btn btn-ghost">Open travel board</Link>
      </div>

      {byRegion.length > 0 && (
        <div className="card">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Where chapters are coming from</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => setRegionFilter('all')} className={`rounded-full border px-3 py-1.5 text-sm ${regionFilter === 'all' ? 'border-navy bg-navy text-white' : 'border-line'}`}>All</button>
            {byRegion.map((r) => (
              <button key={r.code} onClick={() => setRegionFilter(r.code)} title={regionLabel(r.code)}
                className={`rounded-full border px-3 py-1.5 text-sm ${regionFilter === r.code ? 'border-navy bg-navy text-white' : r.code === DAVAO_REGION ? 'border-teal/60' : 'border-line'}`}>
                {shortRegion(r.code)} <span className="opacity-70">· {r.chapters} ch · {r.people} pax</span></button>))}
          </div>
        </div>)}

      <AddChapters existing={data.chapters} onAdded={() => void load()} />

      <div className="flex flex-wrap items-center gap-3">
        <input className="input !w-64" placeholder="Search chapters" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search chapters" />
        {msg && <span className="text-sm text-muted" role="status">{msg}</span>}
      </div>

      <div className="card overflow-x-auto !p-0">
        <table className="w-full">
          <thead className="border-b border-line"><tr>
            <th className="th">Chapter</th><th className="th">Region</th><th className="th">Invitations</th><th className="th">Attendees</th><th className="th">Travel</th><th className="th" />
          </tr></thead>
          <tbody className="divide-y divide-line">
            {shown.length === 0 && <tr><td className="td text-muted" colSpan={6}>No chapters yet. Add your first chapter above.</td></tr>}
            {shown.map((r) => editing === r.c.id ? <EditRow key={r.c.id} c={r.c} onDone={(m) => { setEditing(null); if (m) setMsg(m); void load(); }} /> : (
              <tr key={r.c.id}>
                <td className="td"><div className="font-semibold">{r.c.name}</div><div className="text-xs text-muted">{r.c.city}{r.c.notes ? ` · ${r.c.notes}` : ''}</div></td>
                <td className="td text-sm">{shortRegion(r.c.region)}
                  <div className={`text-xs ${isTravelling(r.c.region) ? 'text-jci' : 'text-[#2c7d69]'}`}>{isTravelling(r.c.region) ? 'Travelling' : 'Local'}</div></td>
                <td className="td text-sm">{r.invites ? <>{r.invites} · {r.slots} slots</> : <span className="text-muted">None</span>}</td>
                <td className="td text-sm"><span className="font-semibold">{r.people}</span>{r.people > 0 && <div className="text-xs text-muted">{r.approved} approved</div>}</td>
                <td className="td text-sm">
                  {r.travellers === 0 ? <span className="text-muted">—</span> : (<>
                    <div>Arrivals {r.withArrival}/{r.travellers} · Stay {r.withStay}/{r.travellers}</div>
                    {r.next && <div className="text-xs text-muted">Next: {fmtDay(r.next.flight_date)}{r.next.flight_time ? ` ${fmtClock(r.next.flight_time)}` : ''} · {r.next.flight_no}</div>}
                  </>)}
                </td>
                <td className="td whitespace-nowrap text-right">
                  <button className="btn btn-ghost !px-3 !py-1.5" onClick={() => setEditing(r.c.id)}>Edit</button>{' '}
                  <button className="btn btn-danger !px-3 !py-1.5" onClick={() => remove(r.c)}>Delete</button>
                </td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
