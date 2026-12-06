import { Link } from 'react-router-dom';
import Attire from '../../components/site/Attire';
import { Countdown, PageHero, Reveal, SectionTitle } from '../../components/site/ui';
import { RSVP_PATH } from '../../config';
import { ABOUT, FAQS, SITE, TBA } from '../../content/site';
import { fmtDate, fmtTime } from '../../lib/format';
import { useEvent } from '../../lib/useEvent';
import { EventFacts } from './Home';

/** Builds an "Add to Google Calendar" link. Assumes a 5-hour evening. */
function calendarLink(title: string, startsAt: string, venue: string | null) {
  const start = new Date(startsAt), end = new Date(start.getTime() + 5 * 3_600_000);
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${f(start)}/${f(end)}`, location: venue ?? '', details: 'JCI Davao' });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export default function EventDetails() {
  const { ev } = useEvent();
  const title = `${SITE.org} ${SITE.eventName} ${SITE.year}`;
  const details: [string, string | JSX.Element][] = [
    ['Date', ev?.starts_at ? fmtDate(ev.starts_at)! : TBA],
    ['Time', ev?.starts_at ? fmtTime(ev.starts_at)! : TBA],
    ['Venue', ev?.venue || TBA],
    ['Attire', <Attire align="left" />],
    ['Arrival', SITE.arrival],
    ['Admission', 'By approved RSVP. One QR ticket per guest.'],
  ];

  return (
    <>
      <PageHero eyebrow="The Event" title="The Evening" intro={SITE.intro}>
        <div className="mt-10"><Countdown to={ev?.starts_at ?? null} /></div>
      </PageHero>

      <section className="px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <EventFacts />
          <div className="mt-16 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <Reveal className="card deco-frame !p-8 sm:!p-10">
              <p className="eyebrow">Event details</p>
              <dl className="mt-6 divide-y divide-ivory/10">
                {details.map(([k, v]) => (
                  <div key={k} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr]">
                    <dt className="font-label text-[0.7rem] tracking-[0.25em] text-teal">{k.toUpperCase()}</dt>
                    <dd className={`font-display text-lg font-medium ${v === TBA ? 'text-muted' : 'text-ivory'}`}>{v}</dd>
                  </div>))}
              </dl>
              <p className="mt-4 text-sm text-muted">{SITE.dressCodeNote}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to={RSVP_PATH} className="btn btn-primary">RSVP</Link>
                {ev?.starts_at && <a className="btn btn-ghost" href={calendarLink(title, ev.starts_at, ev.venue)} target="_blank" rel="noopener noreferrer">Add to calendar</a>}
                {ev?.venue && <a className="btn btn-ghost" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.venue)}`} target="_blank" rel="noopener noreferrer">Open map</a>}
              </div>
            </Reveal>
            <div className="grid gap-6">
              <Reveal delay={100} className="card !p-8">
                <p className="eyebrow">The Induction</p>
                <p className="mt-4 leading-relaxed text-muted">{ABOUT.induction}</p>
              </Reveal>
              <Reveal delay={200} className="card !p-8">
                <p className="eyebrow">The Senate Investiture</p>
                <p className="mt-4 leading-relaxed text-muted">{ABOUT.senate}</p>
              </Reveal>
            </div>
          </div>
          <Reveal delay={300} className="card mt-6 !p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 p-8 sm:p-10">
              <div>
                <p className="eyebrow">Venue</p>
                <h2 className="mt-3 font-display text-xl font-medium text-ivory">Arcadia Active Lifestyle Center</h2>
              </div>
              <a
                className="btn btn-ghost"
                href="https://www.google.com/maps/search/?api=1&query=Arcadia%20Active%20Lifestyle%20Center%2C%20Davao%20City%2C%20Philippines"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open in Google Maps
              </a>
            </div>
            <iframe
              className="block h-[22rem] w-full border-0 sm:h-[26rem]"
              title="Google Maps location for Arcadia Active Lifestyle Center"
              src="https://maps.google.com/maps?q=Arcadia+Active+Lifestyle+Center+Davao+City%2C+Philippines&output=embed"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </Reveal>
        </div>
      </section>

      <section className="px-5 py-16">
        <div className="mx-auto max-w-3xl">
          <SectionTitle eyebrow="Guest information" title="Frequently asked" />
          <div className="mt-12 space-y-3">
            {FAQS.map((f, i) => (
              <Reveal key={f.q} delay={i * 60}>
                <details className="group rounded-2xl border border-ivory/10 bg-midnight/40 px-6 py-5 open:border-teal/50">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-medium text-ivory [&::-webkit-details-marker]:hidden">
                    {f.q}<span className="text-teal transition-transform group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="mt-3 leading-relaxed text-muted">{f.a}</p>
                </details>
              </Reveal>))}
          </div>
        </div>
      </section>
    </>
  );
}
