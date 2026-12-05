import { FormEvent, useState } from 'react';
import { CallMarks, Countdown, Ornament, Reveal } from '../../components/site/ui';
import { FULL_SITE } from '../../config';
import { SITE, TBA } from '../../content/site';
import { fmtDate, fmtTime } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useEvent } from '../../lib/useEvent';

function errorMessage(raw: string): string {
  if (raw.includes('rsvp_closed')) return 'RSVPs are currently closed.';
  if (raw.includes('full')) return 'Sorry, all seats are taken.';
  if (raw.includes('invalid_email')) return 'Please enter a valid email address.';
  if (raw.includes('invalid_')) return 'Please check your details and try again.';
  return 'Something went wrong. Please try again.';
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card deco-frame !p-10 text-center">
      <h2 className="text-xl font-light uppercase tracking-[0.16em] text-ivory sm:text-2xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-md leading-relaxed text-muted">{children}</p>
    </div>
  );
}

export default function Rsvp() {
  const { ev, error: loadError, reload } = useEvent();
  const [done, setDone] = useState<{ reference: string; email: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('website')) return; // honeypot
    setBusy(true); setError('');
    const email = String(f.get('email'));
    const { data, error: err } = await supabase.rpc('submit_rsvp', {
      p_name: String(f.get('name')), p_email: email, p_org: String(f.get('org')), p_position: String(f.get('position')),
    });
    setBusy(false);
    if (err) { setError(errorMessage(err.message)); void reload(); return; }
    setDone({ reference: (data as { reference: string }).reference, email });
    void reload();
    document.getElementById('rsvp')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const seatsText = ev?.show_public_count ? `${ev.seats_left} of ${ev.capacity}` : ev ? (ev.full ? 'Fully booked' : 'Available') : '…';

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="gala-bg absolute inset-0" />
        <div className="relative mx-auto max-w-4xl px-5 pb-14 pt-28 text-center sm:pt-32">
          <Reveal><CallMarks /></Reveal>
          <Reveal delay={100}><p className="mt-10 font-serif text-xl italic text-ivory/80 sm:text-2xl">{FULL_SITE ? "Répondez s'il vous plaît" : `${SITE.org} cordially invites you to the`}</p></Reveal>
          <Reveal delay={180}>
            <h1 className="mt-6 text-[2rem] font-extralight uppercase leading-[1.12] tracking-[0.2em] text-ivory sm:text-5xl sm:tracking-[0.22em]">
              {FULL_SITE ? 'Reserve your seat' : (
                <>Induction
                  <span className="my-3 block font-serif text-2xl font-normal normal-case italic tracking-normal text-teal sm:text-4xl">and</span>
                  Senate Investiture</>)}
            </h1>
          </Reveal>
          <Reveal delay={260}>
            <p className="mt-6 font-label text-xs font-medium uppercase tracking-[0.55em] text-ivory/75 sm:text-sm">Ceremony · {SITE.yearRoman}</p>
            <Ornament className="mt-8" />
          </Reveal>
          <Reveal delay={320}>
            <p className="mx-auto mt-8 max-w-xl leading-relaxed text-muted sm:text-lg">
              Every attendee registers with their own details. Our team reviews each RSVP, and approved guests receive a QR code ticket by email.
            </p>
          </Reveal>
          <Reveal delay={380} className="mt-12">
            <dl className="mx-auto grid max-w-3xl divide-y divide-ivory/10 border-y border-ivory/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-5 py-6"><dt className="font-label text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-teal">Date</dt>
                <dd className="mt-3 font-display text-base font-light uppercase tracking-[0.12em] text-ivory">{ev?.starts_at ? <>{fmtDate(ev.starts_at)}<span className="mt-1 block text-sm normal-case tracking-normal text-muted">{fmtTime(ev.starts_at)}</span></> : TBA}</dd></div>
              <div className="px-5 py-6"><dt className="font-label text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-teal">Venue</dt>
                <dd className="mt-3 font-display text-base font-light uppercase tracking-[0.12em] text-ivory">{ev?.venue || TBA}</dd></div>
              <div className="px-5 py-6"><dt className="font-label text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-teal">Seats</dt>
                <dd className="mt-3 font-display text-base font-light uppercase tracking-[0.12em] text-ivory">{seatsText}</dd></div>
            </dl>
          </Reveal>
          {ev?.starts_at && <Reveal delay={460} className="mt-12"><Countdown to={ev.starts_at} /></Reveal>}
        </div>
      </section>

      <section id="rsvp" className="mx-auto max-w-2xl scroll-mt-24 px-5 pt-4">
        {done ? (
          <div className="card deco-frame !p-10 text-center" role="status">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-teal/60 text-2xl text-teal">✓</span>
            <h2 className="mt-5 text-2xl font-light uppercase tracking-[0.18em] text-ivory">RSVP received</h2>
            <p className="mx-auto mt-4 max-w-md leading-relaxed text-muted">
              Your reference is <strong className="text-teal">{done.reference}</strong>. Once the organizers approve it, your QR code ticket will be sent to <strong className="text-teal">{done.email}</strong>. Please check your spam folder too.
            </p>
            <Ornament className="mt-8" />
            <p className="mt-6 text-sm text-muted">Each attendee must submit their own RSVP with their own email.</p>
          </div>
        ) : loadError ? (
          <div className="card text-red-700" role="alert">We could not load the RSVP form. Please refresh or try again later.</div>
        ) : !ev ? (
          <div className="card text-center text-muted">Loading…</div>
        ) : !ev.rsvp_open ? (
          <Notice title="Registration is by invitation">If you received an invitation link from your contact person or {SITE.org}, open it to claim your slot. Otherwise, please contact the organizers.</Notice>
        ) : ev.full ? (
          <Notice title="Fully booked">All seats have been reserved. Please contact the organizers.</Notice>
        ) : (
          <Reveal>
            <form onSubmit={submit} className="card deco-frame space-y-6 !p-7 sm:!p-10">
              <div className="text-center">
                <p className="eyebrow">Reserve your seat</p>
                <h2 className="mt-4 text-2xl font-light uppercase tracking-[0.18em] text-ivory">RSVP details</h2>
              </div>
              <div><label className="label" htmlFor="name">Full name</label>
                <input id="name" name="name" className="input" required minLength={2} maxLength={120} autoComplete="name" /></div>
              <div><label className="label" htmlFor="email">Email</label>
                <input id="email" name="email" type="email" className="input" required maxLength={200} autoComplete="email" />
                <p className="mt-1.5 text-xs text-muted">Your QR code ticket is sent here after approval.</p></div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div><label className="label" htmlFor="org">Local Organization</label>
                  <input id="org" name="org" className="input" required minLength={2} maxLength={160} placeholder="e.g. JCI Davao" /></div>
                <div><label className="label" htmlFor="position">Position</label>
                  <input id="position" name="position" className="input" required minLength={2} maxLength={120} /></div>
              </div>
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
              {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
              <button className="btn btn-primary w-full !py-3.5 !text-base" disabled={busy}>{busy ? 'Submitting…' : 'Submit RSVP'}</button>
              <p className="text-center text-xs text-muted">No payment needed. Submitting reserves your slot pending approval.</p>
            </form>
          </Reveal>
        )}
        {!FULL_SITE && (
          <p className="mt-10 text-center font-serif text-xl italic text-ivory/70">The full event website, with the program and the 2027 Board, is coming soon.</p>
        )}
      </section>
    </>
  );
}
