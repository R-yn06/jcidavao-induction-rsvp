import { Link } from 'react-router-dom';
import Attire from '../../components/site/Attire';
import { CallMarks, Countdown, Ornament, Reveal, SectionTitle } from '../../components/site/ui';
import { RSVP_PATH } from '../../config';
import { ABOUT, AREAS, EVENTS, JCI, SITE, TBA } from '../../content/site';
import { fmtDate, fmtTime } from '../../lib/format';
import { useEvent } from '../../lib/useEvent';

const LABEL = 'font-label text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-teal';

/** Date / venue / attire strip, shared with the Event page. */
export function EventFacts() {
  const { ev } = useEvent();
  const facts: [string, string, string?][] = [
    ['Date', ev?.starts_at ? fmtDate(ev.starts_at)! : TBA, ev?.starts_at ? fmtTime(ev.starts_at)! : undefined],
    ['Venue', ev?.venue || TBA],
  ];
  return (
    <dl className="mx-auto grid max-w-3xl divide-y divide-ivory/10 border-y border-ivory/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {facts.map(([k, v, sub]) => (
        <div key={k} className="px-5 py-6 text-center">
          <dt className={LABEL}>{k}</dt>
          <dd className={`mt-3 font-display text-base font-light uppercase tracking-[0.12em] ${v === TBA ? 'text-muted' : 'text-ivory'}`}>{v}{sub && <span className="mt-1 block text-sm normal-case tracking-normal text-muted">{sub}</span>}</dd>
        </div>))}
      <div className="px-5 py-6 text-center">
        <dt className={LABEL}>Attire</dt>
        <dd className="mt-3"><Attire /></dd>
      </div>
    </dl>
  );
}

/** The invitation: centred, formal, framed by thin lines. */
function Hero() {
  const { ev } = useEvent();
  return (
    <section className="relative overflow-hidden">
      <div className="gala-bg absolute inset-0" />
      <div className="relative mx-auto flex min-h-[100svh] max-w-4xl flex-col items-center justify-center px-5 pb-20 pt-28 text-center sm:pt-32">
        <Reveal><CallMarks /></Reveal>
        <Reveal delay={100}><p className="mt-10 font-serif text-xl italic text-ivory/80 sm:text-2xl">{SITE.org} cordially invites you to the</p></Reveal>
        <Reveal delay={180}>
          <h1 className="mt-6 text-[2.1rem] font-extralight uppercase leading-[1.12] tracking-[0.2em] text-ivory sm:text-6xl sm:tracking-[0.22em]">
            <span className="mb-4 block font-serif text-[2.5rem] font-normal leading-none normal-case tracking-normal text-teal sm:text-[4.5rem]">79th</span>
            Induction
            <span className="my-3 block font-serif text-2xl font-normal normal-case italic tracking-normal text-teal sm:text-4xl">and</span>
            Turnover Ceremonies
          </h1>
        
        </Reveal>
        <Reveal delay={260}>
          {/* <p className="mt-6 font-label text-xs font-medium uppercase tracking-[0.55em] text-ivory/75 sm:text-sm"> CEREMONIES</p> */}
          <p className="mt-6 font-label text-xs font-medium uppercase tracking-[0.55em] text-ivory/75 sm:text-sm"> · {SITE.yearRoman} ·</p>
          <Ornament className="mt-8" />
        </Reveal>
        <Reveal delay={340}>
          <p className="mx-auto mt-8 max-w-md font-serif text-xl italic leading-snug text-ivory/80 sm:text-2xl">{SITE.tagline}</p>
        </Reveal>
        <Reveal delay={420} className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
          <Link to={RSVP_PATH} className="btn btn-primary !px-10 !py-3.5">Reserve your seat</Link>
          <Link to="/event" className="btn btn-ghost !px-10 !py-3.5">Event details</Link>
          <Link to="/contact" className="btn btn-ghost !px-10 !py-3.5">Contact Us</Link>
        </Reveal>
        {ev?.starts_at && <Reveal delay={520} className="mt-12"><Countdown to={ev.starts_at} /></Reveal>}
      </div>
    </section>
  );
}

function Welcome() {
  return (
    <section id="welcome" className="relative scroll-mt-20 px-5 py-24 sm:py-28">
      <div className="mx-auto max-w-3xl text-center">
        <Reveal><p className="eyebrow">The Evening</p></Reveal>
        <Reveal delay={100}><p className="mt-8 font-serif text-2xl italic leading-relaxed text-ivory sm:text-[2rem] sm:leading-[1.5]">{SITE.intro}</p></Reveal>
        <Reveal delay={200} className="mt-14"><EventFacts /></Reveal>
      </div>
    </section>
  );
}

function Pillars() {
  const items = [
    { k: 'I', title: 'The Induction', text: ABOUT.induction, to: '/program', cta: 'View the program' },
    { k: 'II', title: 'The Senate Investiture', text: ABOUT.senate, to: '/event', cta: 'About the evening' },
    { k: 'III', title: 'The 2027 Board', text: 'Meet the leaders who will take their oath of office and guide JCI Davao through the 2027 JCI year.', to: '/board', cta: 'Meet the Board' },
  ];
  return (
    <section className="relative px-5 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionTitle eyebrow="The Induction Project" title={<>A night of <span className="font-serif normal-case italic tracking-normal text-teal">new beginnings</span></>} />
        <div className="mt-16 grid gap-6 md:grid-cols-3">
          {items.map((it, i) => (
            <Reveal key={it.k} delay={i * 120} as="article" className="card group flex flex-col !p-9 text-center">
              <span className="font-serif text-3xl italic text-teal">{it.k}</span>
              <h3 className="mt-4 font-display text-base font-normal uppercase tracking-[0.2em] text-ivory">{it.title}</h3>
              <div className="hairline mx-auto mt-5 w-12" />
              <p className="mt-5 flex-1 text-sm leading-relaxed text-muted">{it.text}</p>
              <Link to={it.to} className="mt-8 font-label text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-ivory/80 transition-colors hover:text-teal">{it.cta}</Link>
            </Reveal>))}
        </div>
      </div>
    </section>
  );
}

function AboutJci() {
  return (
    <section className="relative px-5 py-24 sm:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2">
        <div>
          <SectionTitle align="left" eyebrow={`About ${SITE.org}`} title={<>Young active citizens <span className="font-serif normal-case italic tracking-normal text-teal">creating positive change</span></>} intro={ABOUT.jciDavao} />
          <Reveal delay={150} className="mt-10 grid gap-6 sm:grid-cols-2">
            {[['Mission', JCI.mission], ['Vision', JCI.vision]].map(([k, v]) => (
              <div key={k} className="border-l border-teal/40 pl-5">
                <p className={LABEL}>JCI {k}</p>
                <p className="mt-2 font-serif text-xl italic leading-snug text-ivory">{v}</p>
              </div>))}
          </Reveal>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {AREAS.map((a, i) => (
            <Reveal key={a.title} delay={i * 100} className="card !p-7">
              <p className={LABEL}>Area of opportunity</p>
              <h3 className="mt-3 font-display text-base font-normal uppercase tracking-[0.18em] text-ivory">{a.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">{a.text}</p>
            </Reveal>))}
        </div>
      </div>
    </section>
  );
}

function Events() {
  const { ev } = useEvent();
  const dateOf = (e: (typeof EVENTS)[number]) => (e.status === 'featured' && ev?.starts_at ? fmtDate(ev.starts_at)! : e.date);
  return (
    <section className="px-5 py-24 sm:py-28">
      <div className="mx-auto max-w-5xl">
        <SectionTitle eyebrow={`${SITE.org} Events`} title="Our year in service" intro="Highlights from the JCI Davao calendar." />
        <ol className="relative mt-16 space-y-6 before:absolute before:bottom-0 before:left-[11px] before:top-0 before:w-px before:bg-gradient-to-b before:from-teal/60 before:via-ivory/15 before:to-transparent sm:before:left-1/2">
          {EVENTS.map((e, i) => (
            <Reveal as="li" key={e.title} delay={i * 100} className={`relative pl-10 sm:w-1/2 sm:pl-0 ${i % 2 ? 'sm:ml-auto sm:pl-12' : 'sm:pr-12 sm:text-right'}`}>
              <span className={`absolute left-[7px] top-8 h-[9px] w-[9px] rotate-45 border ${e.status === 'featured' ? 'border-teal bg-teal' : 'border-ivory/40 bg-night'} sm:left-auto ${i % 2 ? 'sm:-left-[5px]' : 'sm:-right-[4px]'}`} aria-hidden />
              <div className="card !p-7">
                <p className={LABEL}>{e.status === 'featured' ? 'Featured' : e.status === 'past' ? 'Past' : 'Upcoming'} · {dateOf(e)}</p>
                <h3 className="mt-3 font-display text-lg font-normal text-ivory">{e.title}</h3>
                {(e.place || (e.status === 'featured' && ev?.venue)) && <p className="mt-1 text-sm text-ivory/60">{e.place || ev?.venue}</p>}
                <p className="mt-3 text-sm leading-relaxed text-muted">{e.text}</p>
                {e.link && <Link to={e.link} className="mt-5 inline-block font-label text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-ivory/80 hover:text-teal">Learn more</Link>}
              </div>
            </Reveal>))}
        </ol>
      </div>
    </section>
  );
}

function Creed() {
  return (
    <section className="relative overflow-hidden px-5 py-24 sm:py-32">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(23_19_60/0.85),transparent_70%)]" aria-hidden />
      <div className="relative mx-auto max-w-3xl text-center">
        <Reveal><p className="eyebrow">The JCI Creed</p></Reveal>
        <Reveal delay={100}><p className="mt-8 font-display text-xl font-extralight uppercase tracking-[0.4em] text-ivory">We believe</p></Reveal>
        <div className="mt-8 space-y-3">
          {JCI.creed.map((line, i) => (
            <Reveal key={i} delay={150 + i * 90}><p className="font-serif text-xl italic leading-relaxed text-ivory/90 sm:text-[1.65rem]">{line}</p></Reveal>))}
        </div>
        <Reveal delay={800}><Ornament className="mt-12" /></Reveal>
      </div>
    </section>
  );
}

function Explore() {
  const cards = [
    { to: '/program', k: 'Program', t: 'The order of the evening. Details coming very soon.' },
    { to: '/quill', k: 'The Quill', t: 'The publication of JCI Davao: stories, messages and features.' },
    { to: '/board', k: 'Board 2027', t: 'The incoming Board of Directors of JCI Davao.' },
  ];
  return (
    <section className="px-5 pb-8 pt-4">
      <div className="mx-auto grid max-w-7xl gap-6 md:grid-cols-3">
        {cards.map((c, i) => (
          <Reveal key={c.to} delay={i * 100}>
            <Link to={c.to} className="card group block h-full !p-8 text-center transition-colors duration-500 hover:!border-teal/50">
              <p className={LABEL}>Explore</p>
              <h3 className="mt-4 font-display text-lg font-light uppercase tracking-[0.2em] text-ivory">{c.k}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">{c.t}</p>
            </Link>
          </Reveal>))}
      </div>
    </section>
  );
}

function FinalCta() {
  const { ev } = useEvent();
  return (
    <section className="px-5 pt-20">
      <Reveal className="deco-frame relative mx-auto max-w-4xl overflow-hidden rounded-2xl border border-ivory/10 px-6 py-16 text-center sm:px-12 sm:py-20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(32_74_145/0.6),transparent_65%),rgb(23_19_60/0.7)]" aria-hidden />
        <div className="relative">
          <p className="font-serif text-xl italic text-ivory/80">Répondez s'il vous plaît</p>
          <h2 className="mt-5 text-2xl font-extralight uppercase tracking-[0.2em] text-ivory sm:text-4xl">Join us for the evening</h2>
          <Ornament className="mt-7" />
          <p className="mx-auto mt-7 max-w-xl text-ivory/70">
            Seats are limited{ev?.show_public_count && ev.capacity ? ` to ${ev.capacity}` : ''}. Every attendee registers with their own details, and approved guests receive a QR ticket by email.
          </p>
          <Link to={RSVP_PATH} className="btn btn-primary mt-9 !px-10 !py-3.5">RSVP</Link>
        </div>
      </Reveal>
    </section>
  );
}

export default function Home() {
  return (<><Hero /><Welcome /><Pillars /><AboutJci /><Events /><Creed /><Explore /><FinalCta /></>);
}
