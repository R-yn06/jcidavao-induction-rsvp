import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import ChapterSelect, { LockedChapter } from '../components/ChapterSelect';
import ClaimEditor from '../components/ClaimEditor';
import Travel, { linkTravelApi, travelStatus } from '../components/invite/Travel';
import { PublicHistory } from '../components/ClaimHistory';
import { CallMarks, Ornament } from '../components/site/ui';
import { SITE } from '../content/site';
import { categoryLabel } from '../lib/categories';
import { fmtDate, fmtStamp, fmtTime } from '../lib/format';
import { RSVP_PATH } from '../config';
import { inviteErrorText as errorText } from '../lib/inviteErrors';
import { regionName } from '../lib/regions';
import { configured, supabase } from '../lib/supabase';
import type { PublicInvitation } from '../lib/types';

function readHash() {
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return { id: p.get('invitation') ?? '', code: p.get('code') ?? '' };
}


export default function Invite() {
  const { shortCode } = useParams<{ shortCode: string }>();
  const legacy = useMemo(readHash, []);
  const { id, code } = legacy;
  const [opened, setOpened] = useState(() => new URLSearchParams(window.location.search).get('section') === 'travel');
  const [opening, setOpening] = useState(false);
  const [zooming, setZooming] = useState(false);
  const gateRef = useRef<HTMLElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const letterRef = useRef<HTMLSpanElement>(null);
  const invitationHeadingRef = useRef<HTMLHeadingElement>(null);
  const openedFromGate = useRef(false);
  const [inv, setInv] = useState<PublicInvitation | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'invalid' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ reference: string; email: string } | null>(null);
  const [editing, setEditing] = useState<{ id: string; mode: 'edit' | 'cancel' } | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!configured) { setState('invalid'); return; }
    let data: unknown;
    let e: { message: string } | null = null;
    if (shortCode) {
      const result = await supabase.rpc('get_invitation_short', { p_short_code: shortCode });
      data = result.data;
      e = result.error;
      if (e) { setState('error'); return; }
      if (!data) { setState('invalid'); return; }
    } else {
      if (!legacy.id || !legacy.code) { setState('invalid'); return; }
      const result = await supabase.rpc('get_invitation', { p_id: legacy.id, p_code: legacy.code });
      data = result.data;
      e = result.error;
    }
    if (e) { setState('error'); return; }
    if (!data) { setState('invalid'); return; }
    const d = data as Partial<PublicInvitation>;
    // Tolerate an older database (before 0005): no history and no claim ids.
    setInv({
      ...d, invitation_type: d.invitation_type ?? 'chapter',
      claimants: d.claimants ?? [], history: d.history ?? [], chapters: d.chapters ?? [], flights: d.flights ?? [],
      stays: (d.stays ?? []).map((s) => ({ ...s, accommodation_type: s.accommodation_type ?? 'other' })),
      travel: d.travel ?? false,
    } as PublicInvitation); setState('ready');
  }, [shortCode, legacy]);
  useEffect(() => { void load(); }, [load]);
  // Links from My RSVP can jump straight to the travel section (?section=travel).
  useEffect(() => {
    if (state !== 'ready' || new URLSearchParams(window.location.search).get('section') !== 'travel') return;
    const t = setTimeout(() => document.getElementById('travel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => {
    if (opened) {
      if (openedFromGate.current) {
        invitationHeadingRef.current?.focus({ preventScroll: true });
        openedFromGate.current = false;
      }
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    openButtonRef.current?.focus({ preventScroll: true });
    const keepFocusInGate = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && gateRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        openButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', keepFocusInGate);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', keepFocusInGate);
    };
  }, [opened]);
  useEffect(() => {
    if (!opening) return;
    const timeout = window.setTimeout(() => {
      const letter = letterRef.current;
      if (letter) {
        const rect = letter.getBoundingClientRect();
        gateRef.current?.style.setProperty('--invite-zoom-x', `${window.innerWidth / 2 - (rect.left + rect.width / 2)}px`);
        gateRef.current?.style.setProperty('--invite-zoom-y', `${window.innerHeight / 2 - (rect.top + rect.height / 2)}px`);
        gateRef.current?.style.setProperty('--invite-zoom-scale', `${Math.max(window.innerWidth / rect.width, window.innerHeight / rect.height) * 1.08}`);
      }
      setZooming(true);
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [opening]);
  useEffect(() => {
    if (!zooming) return;
    const timeout = window.setTimeout(() => {
      setOpening(false);
      setZooming(false);
      setOpened(true);
    }, 1750);
    return () => window.clearTimeout(timeout);
  }, [zooming]);

  function openInvitation() {
    if (opening) return;
    openedFromGate.current = true;
    setOpening(true);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (f.get('website')) return; // honeypot
    setBusy(true); setError('');
    const email = String(f.get('email'));
    const text = (name: string) => String(f.get(name) ?? '').trim();
    const args = {
      p_name: String(f.get('name')), p_position: String(f.get('position')),
      p_chapter: String(f.get('chapter') ?? ''), p_chapter_id: String(f.get('chapter_id') ?? '') || null,
      p_mobile: String(f.get('mobile')), p_email: email, p_messenger: String(f.get('messenger') ?? ''),
      p_travel: {
        arrival: { airline: text('arrival_airline'), flight_no: text('arrival_flight_no'), date: text('arrival_date'), time: text('arrival_time'), airport: text('arrival_airport'), notes: text('arrival_notes') },
        departure: { airline: text('departure_airline'), flight_no: text('departure_flight_no'), date: text('departure_date'), time: text('departure_time'), airport: text('departure_airport'), notes: text('departure_notes') },
        stay: { type: text('stay_type') || 'other', name: text('stay_name'), address: text('stay_address'), map_url: text('stay_map_url'), check_in: text('stay_check_in'), check_out: text('stay_check_out'), notes: text('stay_notes') },
      },
    };
    const { data, error: err } = shortCode
      ? await supabase.rpc('claim_invitation_short_with_travel', { p_short_code: shortCode, ...args })
      : await supabase.rpc('claim_invitation_with_travel', { p_id: id, p_code: code, ...args });
    setBusy(false);
    if (err) { setError(errorText(err.message)); void load(); return; }
    setDone({ reference: (data as { reference: string }).reference, email });
    form.reset();
    void load();
  }

  const left = inv ? Math.max(inv.slots - inv.claimed, 0) : 0;
  const open = inv?.status === 'active' && left > 0;

  const openingOverlay = !opened && createPortal(
      <section ref={gateRef} className={`invite-opening invite-opening-motion${opening ? ' is-opening' : ''}${zooming ? ' is-zooming' : ''}`} role="dialog" aria-modal="true" aria-busy={opening} aria-labelledby="invite-opening-title">
        <div className="invite-opening__atmosphere" aria-hidden="true" />
        <div className="invite-opening__content">
          <p className="invite-opening__mark">{SITE.org}<span aria-hidden="true"> · </span>{SITE.yearRoman}</p>
          <Ornament className="invite-opening__ornament" />
          <p className="eyebrow invite-opening__eyebrow">A formal invitation</p>
          <h1 id="invite-opening-title" className="invite-opening__title">
            <span className="invite-opening__sentiment">You are cordially invited</span>
            <span className="invite-opening__event">{SITE.eventName}</span>
          </h1>
          <p className="invite-opening__year">{SITE.year}</p>

          <button ref={openButtonRef} type="button" className="invite-opening__control" onClick={openInvitation} aria-label="Open your JCI Davao invitation" aria-disabled={opening}>
            <span className="invite-opening__envelope" aria-hidden="true">
              <span ref={letterRef} className="invite-opening__letter">
                <span className="invite-opening__letter-rule" />
                <span className="invite-opening__letter-copy">With honour,<br />we invite you</span>
                <span className="invite-opening__letter-rule invite-opening__letter-rule--short" />
              </span>
              <span className="invite-opening__envelope-back" />
              <span className="invite-opening__envelope-front" />
              <span className="invite-opening__flap" />
              <span className="invite-opening__seal"><img src="/brand/logo-dark.png" alt="" className="invite-opening__seal-mark" /></span>
            </span>
            <span className="invite-opening__action" aria-live="polite">{opening ? 'The invitation is opening' : 'Touch the seal to open'}</span>
          </button>
          <p className="invite-opening__note">An evening of oath, honour and fellowship</p>
        </div>
      </section>,
      document.body,
    );

  return (
    <>
      {openingOverlay}
      <div className={`invite-page${!opened ? ' invite-opening-motion is-entering' : ''}${zooming ? ' is-revealing' : ''}`} aria-hidden={!opened}>
      <section className="relative overflow-hidden">
        <div className="gala-bg absolute inset-0" />
        <div className="relative mx-auto max-w-3xl px-5 pb-14 pt-32 text-center sm:pt-40">
          <CallMarks />
          <p className="eyebrow mt-10 block">{inv ? (inv.is_public ? 'Your RSVP' : categoryLabel(inv.category)) : 'Invitation'}</p>
          <h1 ref={invitationHeadingRef} tabIndex={-1} className="mt-5 text-2xl font-extralight uppercase leading-[1.2] tracking-[0.16em] text-ivory sm:text-4xl">
            {inv ? <>
              <span className="block font-serif text-xl normal-case italic tracking-normal text-ivory/80 sm:text-2xl">You are cordially invited,</span>
              <span className="mt-3 block">{inv.group_name}</span>
              {inv.invitation_type === 'individual' && inv.position && (
                <span className="mt-1 block font-label text-base font-medium normal-case tracking-[0.08em] text-teal">{inv.position}</span>
              )}
            </> : 'Your invitation'}
          </h1>
          <Ornament className="mt-6" />
          {inv && (
            <>
              <p className="mx-auto mt-6 max-w-xl leading-relaxed text-muted">{inv.is_public
                ? <>{inv.event.title}. Here you can review and update your RSVP. Once approved, your QR ticket is sent by email.</>
                : <>{inv.event.title}. Each attendee claims one slot with their own details. Approved attendees receive their QR ticket by email.</>}</p>
              {inv.travel && (
                <p className="mx-auto mt-4 max-w-xl text-sm text-ivory/80">Travelling from {regionName(inv.region)}? You can add your flights and accommodation on this same page,{' '}
                  <a href="#travel" className="text-teal underline">below</a>, and update them any time.</p>)}
              <dl className="deco-frame mx-auto mt-8 grid max-w-2xl divide-y divide-ivory/10 overflow-hidden rounded-2xl border border-ivory/10 bg-midnight/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-4 py-4"><dt className="font-label text-[0.65rem] tracking-[0.3em] text-teal">DATE</dt>
                  <dd className="mt-2 font-display text-lg text-ivory">{inv.event.starts_at ? <>{fmtDate(inv.event.starts_at)}<span className="block text-sm text-muted">{fmtTime(inv.event.starts_at)}</span></> : 'To be announced'}</dd></div>
                <div className="px-4 py-4"><dt className="font-label text-[0.65rem] tracking-[0.3em] text-teal">VENUE</dt>
                  <dd className="mt-2 font-display text-lg text-ivory">{inv.event.venue || 'To be announced'}</dd></div>
                <div className="px-4 py-4"><dt className="font-label text-[0.65rem] tracking-[0.3em] text-teal">{inv.is_public ? 'SEAT' : 'SLOTS LEFT'}</dt>
                  <dd className="mt-2 font-display text-lg text-signal">{inv.is_public ? (inv.claimed ? '1 reserved' : 'Cancelled') : `${left} of ${inv.slots}`}</dd></div>
              </dl>
            </>
          )}
        </div>
      </section>

        <div className="mx-auto max-w-3xl space-y-6 px-5 pt-10">
          {state === 'loading' && <div className="card text-muted">Loading…</div>}
          {state === 'invalid' && <div className="card" role="alert"><h2 className="text-xl">Invitation not found</h2>
            <p className="mt-2 text-muted">This link is incomplete or no longer valid. Please ask your contact person or JCI Davao for the latest link.</p></div>}
          {state === 'error' && <div className="card text-red-700" role="alert">We could not load your invitation. Please refresh or try again later.</div>}

          {done && (
            <div className="card deco-frame" role="status">
              <h2 className="text-3xl text-ivory">Slot claimed</h2>
              <p className="mt-2 text-muted">Your reference is <strong className="text-signal">{done.reference}</strong>. Once approved, your QR ticket will be sent to <strong className="text-signal">{done.email}</strong>. Please check your spam folder too.</p>
              {open && <p className="mt-2 text-sm text-muted">The form below is ready for the next attendee.</p>}
              {inv?.travel && <a href="#travel" className="btn btn-primary mt-5">Next: add flights and accommodation</a>}
            </div>
          )}

          {state === 'ready' && inv && inv.is_public && inv.claimed === 0 && (
            <div className="card text-center"><h2 className="text-xl">This RSVP was cancelled</h2>
              <p className="mt-2 text-muted">You can RSVP again on the <a href={RSVP_PATH} className="text-teal underline">RSVP page</a>.</p></div>)}

          {state === 'ready' && inv && !inv.is_public && (inv.status !== 'active' ? (
            <div className="card"><h2 className="text-xl">This invitation is closed</h2><p className="mt-2 text-muted">Please contact JCI Davao if you still need a slot.</p></div>
          ) : left === 0 ? (
            <div className="card"><h2 className="text-xl">All slots are claimed</h2><p className="mt-2 text-muted">Every slot on this invitation has been taken. Please contact your contact person or JCI Davao.</p></div>
          ) : (
            <form onSubmit={submit} className="card deco-frame space-y-6 !p-7 sm:!p-10">
              <div><p className="eyebrow">Claim a slot</p><h2 className="mt-2 text-4xl text-ivory">Attendee details</h2>
                <p className="mt-1 text-sm text-muted">One form per attendee. Use the attendee's own email: the QR ticket is sent there.</p></div>
              <div><label className="label" htmlFor="name">Full name</label>
                <input id="name" name="name" className="input" required minLength={2} maxLength={120} autoComplete="name" /></div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div><label className="label" htmlFor="position">Position</label>
                  <input id="position" name="position" className="input" required minLength={2} maxLength={120} /></div>
                {inv.invitation_type !== 'individual' && <div><label className="label" htmlFor="chapter">Chapter</label>
                  {inv.chapter_id && inv.chapter_name
                    ? <LockedChapter id="chapter" name={inv.chapter_name} />
                    : <ChapterSelect id="chapter" chapters={inv.chapters} />}</div>}
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div><label className="label" htmlFor="mobile">Mobile number</label>
                  <input id="mobile" name="mobile" type="tel" className="input" required maxLength={25} pattern="\+?[0-9][0-9 ()\-]{6,24}" placeholder="0917 123 4567" autoComplete="tel" /></div>
                <div><label className="label" htmlFor="email">Email</label>
                  <input id="email" name="email" type="email" className="input" required maxLength={200} autoComplete="email" /></div>
              </div>
              <div><label className="label" htmlFor="messenger">Messenger link <span className="font-normal text-muted">(optional)</span></label>
                <input id="messenger" name="messenger" type="url" className="input" maxLength={300} placeholder="https://m.me/yourname" /></div>
              {inv.travel && <fieldset className="space-y-5 rounded-xl border border-line p-4 sm:p-5">
                <legend className="px-2 font-display text-xl text-ivory">Flight and accommodation details <span className="text-sm text-muted">(optional)</span></legend>
                <p className="text-sm text-muted">You may update or complete your flight and accommodation details at a later time once your travel arrangements have been finalized.</p>
                {(['arrival', 'departure'] as const).map((direction) => {
                  const label = direction === 'arrival' ? 'Arrival flight' : 'Departure flight';
                  return <div key={direction} className="space-y-3">
                    <h3 className="text-sm font-semibold text-teal">{label}</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><label className="label" htmlFor={`${direction}_airline`}>Airline <span className="font-normal text-muted">(optional)</span></label>
                        <input id={`${direction}_airline`} name={`${direction}_airline`} className="input" maxLength={80} /></div>
                      <div><label className="label" htmlFor={`${direction}_flight_no`}>Flight number <span className="font-normal text-muted">(optional)</span></label>
                        <input id={`${direction}_flight_no`} name={`${direction}_flight_no`} className="input uppercase" maxLength={12} placeholder="e.g. PR 2813" /></div>
                      <div><label className="label" htmlFor={`${direction}_date`}>{direction === 'arrival' ? 'Arrival date' : 'Departure date'}</label>
                        <input id={`${direction}_date`} name={`${direction}_date`} type="date" className="input" /></div>
                      <div><label className="label" htmlFor={`${direction}_time`}>{direction === 'arrival' ? 'Arrival time' : 'Departure time'}</label>
                        <input id={`${direction}_time`} name={`${direction}_time`} type="time" className="input" /></div>
                      <div className="sm:col-span-2"><label className="label" htmlFor={`${direction}_airport`}>{direction === 'arrival' ? 'Departure location' : 'Destination'}</label>
                        <input id={`${direction}_airport`} name={`${direction}_airport`} className="input" maxLength={80} placeholder={direction === 'arrival' ? 'e.g. Manila (MNL)' : 'e.g. Manila (MNL)'} /></div>
                      <div className="sm:col-span-2"><label className="label" htmlFor={`${direction}_notes`}>Additional flight information</label>
                        <input id={`${direction}_notes`} name={`${direction}_notes`} className="input" maxLength={300} /></div>
                    </div>
                  </div>;
                })}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-teal">Accommodation</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className="label" htmlFor="stay_type">Accommodation type</label>
                      <select id="stay_type" name="stay_type" className="input"><option value="other">Other</option><option value="hotel">Hotel</option><option value="airbnb">Airbnb</option></select></div>
                    <div><label className="label" htmlFor="stay_name">Accommodation name</label>
                      <input id="stay_name" name="stay_name" className="input" maxLength={160} /></div>
                    <div className="sm:col-span-2"><label className="label" htmlFor="stay_address">Address or location</label>
                      <input id="stay_address" name="stay_address" className="input" maxLength={300} /></div>
                    <div className="sm:col-span-2"><label className="label" htmlFor="stay_map_url">Location link</label>
                      <input id="stay_map_url" name="stay_map_url" type="url" className="input" maxLength={500} placeholder="https://maps.app.goo.gl/…" /></div>
                    <div><label className="label" htmlFor="stay_check_in">Check-in date</label>
                      <input id="stay_check_in" name="stay_check_in" type="date" className="input" /></div>
                    <div><label className="label" htmlFor="stay_check_out">Check-out date</label>
                      <input id="stay_check_out" name="stay_check_out" type="date" className="input" /></div>
                    <div className="sm:col-span-2"><label className="label" htmlFor="stay_notes">Additional accommodation information</label>
                      <input id="stay_notes" name="stay_notes" className="input" maxLength={300} /></div>
                  </div>
                </div>
              </fieldset>}
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
              {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
              <button className="btn btn-primary w-full !py-3 !text-base" disabled={busy}>{busy ? 'Submitting…' : 'Claim my slot'}</button>
              <p className="text-center text-xs text-muted">Your name, position and email will be visible to others using this invitation link. Anyone with the link can edit or cancel a slot, and every change is logged with their name.</p>
            </form>
          ))}

          {state === 'ready' && inv && (
            <div className="card !p-0">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <h2 className="text-2xl text-ivory">{inv.is_public ? 'Your details' : 'Who has claimed a slot'}</h2>{!inv.is_public && <span className="text-sm text-muted">{inv.claimed} of {inv.slots}</span>}
              </div>
              {notice && <p className="border-b border-line bg-teal/10 px-5 py-3 text-sm" role="status">{notice}</p>}
              {inv.claimants.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No one yet.</p> : (
                <ol className="divide-y divide-line text-sm">
                  {inv.claimants.map((c, i) => (
                    <li key={c.id ?? i} className="px-5 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold">{i + 1}. {c.name}</div>
                          <div className="text-muted">{c.position}{inv.invitation_type !== 'individual' && c.chapter ? ` · ${c.chapter}` : ''}</div>
                          <div className="text-muted">{c.email}</div>
                          {inv.travel && (() => { const t = travelStatus(inv, c.id); return (
                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[0.65rem]">
                              {([['arrival', 'Arrival'], ['departure', 'Departure'], ['stay', 'Stay']] as const).map(([k, l]) => (
                                <span key={k} className={`rounded-full border px-2 py-0.5 ${t[k] === 'submitted' ? 'border-teal/50 text-teal' : t[k] === 'incomplete' ? 'border-orange/50 text-orange' : 'border-line text-muted'}`}>
                                  {l}: {t[k] === 'submitted' ? 'Submitted' : t[k] === 'incomplete' ? 'Incomplete' : 'Not submitted'}
                                </span>))}
                            </div>); })()}
                          {c.last_edit && <div className="text-xs text-muted">Edited by: <span className="font-semibold text-ink">{c.last_edit.by}</span> · {fmtStamp(c.last_edit.at)}</div>}
                        </div>
                        {inv.status === 'active' && c.id && (c.checked_in ? <span className="badge bg-teal/20 text-teal">Checked in</span> : (
                          <div className="flex gap-2">
                            <button className="btn btn-ghost !px-3 !py-1.5" onClick={() => { setNotice(''); setEditing({ id: c.id, mode: 'edit' }); }}>Edit</button>
                            <button className="btn btn-danger !px-3 !py-1.5" onClick={() => { setNotice(''); setEditing({ id: c.id, mode: 'cancel' }); }}>Cancel</button>
                          </div>))}
                      </div>
                      {editing?.id === c.id && (
                        <ClaimEditor key={`${c.id}-${editing.mode}`} inviteId={id} code={code} shortCode={shortCode} claimant={c} chapters={inv.chapters} chapterLocked={!!inv.chapter_id} invitationType={inv.invitation_type} mode={editing.mode} errorText={errorText}
                          onClose={() => setEditing(null)}
                          onDone={(m) => { setEditing(null); setNotice(m); setDone(null); void load(); }} />)}
                    </li>))}
                </ol>)}
            </div>
          )}

          {state === 'ready' && inv && inv.travel && <Travel inv={inv} api={linkTravelApi(id, code, shortCode)} onChanged={() => void load()} errorText={errorText} />}

          {state === 'ready' && inv && inv.history.length > 0 && (
            <details className="card !p-0">
              <summary className="cursor-pointer px-5 py-4 font-display text-2xl text-ivory">History ({inv.history.length})</summary>
              <div className="border-t border-line"><PublicHistory entries={inv.history} /></div>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
