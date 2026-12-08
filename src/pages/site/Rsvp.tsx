import { Link } from 'react-router-dom';
import PublicRsvpForm from '../../components/PublicRsvpForm';
import { CallMarks, Countdown, Ornament, Reveal } from '../../components/site/ui';
import { FULL_SITE } from '../../config';
import { SITE, TBA } from '../../content/site';
import { fmtDate, fmtTime } from '../../lib/format';
import { useEvent } from '../../lib/useEvent';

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
                <><span className="mb-4 block font-label text-sm font-semibold tracking-[0.5em] text-teal sm:text-base">79th</span>
                  Induction
                  <span className="my-3 block font-serif text-2xl font-normal normal-case italic tracking-normal text-teal sm:text-4xl">and</span>
                  Turnover</>)}
            </h1>
          </Reveal>
          <Reveal delay={260}>
            <p className="mt-6 font-label text-xs font-medium uppercase tracking-[0.55em] text-ivory/75 sm:text-sm">Ceremonies · {SITE.yearRoman}</p>
            <Ornament className="mt-8" />
          </Reveal>
          <Reveal delay={320}>
            <p className="mx-auto mt-8 max-w-xl leading-relaxed text-muted sm:text-lg">
              Every attendee registers with their own details. Our team reviews each RSVP, and approved guests receive a QR code ticket by email.
            </p>
          </Reveal>
          <Reveal delay={360} className="mt-7">
            <Link to="/contact" className="btn btn-ghost !px-8 !py-3">Contact Us</Link>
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
        {loadError ? (
          <div className="card text-red-700" role="alert">We could not load the RSVP form. Please refresh or try again later.</div>
        ) : !ev ? (
          <div className="card text-center text-muted">Loading…</div>
        ) : !ev.rsvp_open ? (
          <Notice title="Registration is by invitation">If you received an invitation link from your contact person or {SITE.org}, open it to claim your slot. Otherwise, please contact the organizers.</Notice>
        ) : ev.full ? (
          <Notice title="Fully booked">All seats have been reserved. Please contact the organizers.</Notice>
        ) : (
          <Reveal><PublicRsvpForm onSubmitted={() => void reload()} /></Reveal>
        )}
        <p className="mt-8 text-center text-sm text-muted">Already RSVP'd, or invited through a link? <Link to="/my-rsvp" className="text-teal underline">Open My RSVP</Link> to view or edit it.</p>
        {!FULL_SITE && (
          <p className="mt-10 text-center font-serif text-xl italic text-ivory/70">The full event website, with the program and the 2027 Board, is coming soon.</p>
        )}
      </section>
    </>
  );
}
