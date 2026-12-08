import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useLocation } from 'react-router-dom';
import AccommodationCard from '../../components/explore/AccommodationCard';
import DestinationCard from '../../components/explore/DestinationCard';
import { SearchIcon } from '../../components/explore/icons';
import { Ornament, Reveal, SectionTitle } from '../../components/site/ui';
import {
  ACCOMMODATION_CATEGORIES, ACCOMMODATION_DISCLAIMER, ACCOMMODATIONS, CONDO_NOTE, DESTINATIONS, EXPERIENCE_CATEGORIES,
  EXPERIENCES, EXPLORE_HERO, type AccommodationCategory, type PhotoCredit,
} from '../../content/explore';

type Filter = 'all' | AccommodationCategory;
const FILTERS: [Filter, string][] = [['all', 'All'], ['hotel', ACCOMMODATION_CATEGORIES.hotel.label], ['condo', ACCOMMODATION_CATEGORIES.condo.label]];
/** Card cell: 1 column on phones, 2 on tablets, 3 on desktop; partial rows are centred. */
const CELL3 = 'w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)]';
const SECTIONS = [['where-to-stay', 'Where to stay'], ['discover-davao', 'Discover Davao'], ['food-and-experiences', 'Food & experiences']] as const;

/** Case- and accent-insensitive text for search. */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  history.replaceState(null, '', `#${id}`);
}
const jump = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); scrollTo(id); };

function Credit({ c, label }: { c: PhotoCredit; label?: string }) {
  return (
    <>
      {label && <>{label}: </>}
      <a href={c.source} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-ivory hover:underline">{c.author}</a>
      {', '}
      <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license" className="underline-offset-2 hover:text-ivory hover:underline">{c.license}</a>
    </>
  );
}

/* React 18 only knows the lowercase `fetchpriority` attribute. */
function Hero() {
  return (
    <section className="relative flex min-h-[78svh] items-end overflow-hidden sm:min-h-[82svh]">
      <img src={EXPLORE_HERO.src} srcSet={EXPLORE_HERO.srcSet} sizes="100vw" alt={EXPLORE_HERO.alt}
        {...{ fetchpriority: 'high' }} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      {/* Overlay for readability, tinted with the brand midnight. */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(10_9_32/0.55)_0%,rgb(10_9_32/0.45)_30%,rgb(10_9_32/0.7)_55%,rgb(10_9_32/0.9)_80%,#0A0920_100%)]" aria-hidden />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(32_74_145/0.35),transparent_60%)]" aria-hidden />
      <div className="relative mx-auto w-full max-w-4xl px-5 pb-16 pt-32 text-center sm:pb-20">
        <p className="eyebrow">Visitor guide</p>
        <h1 className="mt-5 text-4xl font-light uppercase leading-[1.1] tracking-[0.16em] text-ivory sm:text-6xl">Explore Davao</h1>
        <Ornament className="mt-7" />
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ivory/85 sm:text-lg">
          Make the most of your stay in Davao City. Discover recommended accommodations, local attractions, and experiences worth exploring during your visit to the JCI Davao Induction.
        </p>
        <nav aria-label="On this page" className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a href="#where-to-stay" onClick={jump('where-to-stay')} className="btn btn-primary !px-8 !py-3">Where to stay</a>
          <a href="#discover-davao" onClick={jump('discover-davao')} className="btn btn-ghost !px-8 !py-3">Discover Davao</a>
        </nav>
      </div>
      {EXPLORE_HERO.credit && (
        <p className="absolute bottom-2 right-3 text-[0.65rem] text-ivory/50"><Credit c={EXPLORE_HERO.credit} label="Photo" /></p>)}
    </section>
  );
}

/** Pills that stay under the header while scrolling, for jumping between sections. */
function SectionNav() {
  return (
    <div className="sticky top-[60px] z-20 border-y border-ivory/10 bg-night/80 backdrop-blur-xl sm:top-[72px]">
      <nav aria-label="Explore Davao sections" className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 py-3 [scrollbar-width:none]">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} onClick={jump(id)}
            className="shrink-0 rounded-full border border-ivory/15 px-4 py-1.5 font-label text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-ivory/80 transition-colors hover:border-teal/60 hover:text-ivory">
            {label}</a>))}
      </nav>
    </div>
  );
}

function WhereToStay() {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const results = useMemo(() => {
    const needle = norm(q.trim());
    return ACCOMMODATIONS.filter((a) => (filter === 'all' || a.category === filter)
      && (!needle || norm(`${a.name} ${a.address} ${a.area}`).includes(needle)))
      .sort((a, b) => Number(b.id === 'matina-enclaves') - Number(a.id === 'matina-enclaves'));
  }, [filter, q]);
  const counts = useMemo(() => ({
    all: ACCOMMODATIONS.length,
    hotel: ACCOMMODATIONS.filter((a) => a.category === 'hotel').length,
    condo: ACCOMMODATIONS.filter((a) => a.category === 'condo').length,
  }), []);
  const showsCondos = results.some((a) => a.category === 'condo');

  return (
    <section id="where-to-stay" aria-labelledby="where-to-stay-title" className="scroll-mt-36 px-5 pt-20 sm:pt-24">
      <div className="mx-auto max-w-7xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Where to stay</p>
          <h2 id="where-to-stay-title" className="mt-5 text-2xl font-light uppercase leading-snug tracking-[0.14em] text-ivory sm:text-[2.1rem]">Recommended accommodations</h2>
          <Ornament className="mt-6" />
          <p className="mt-6 text-base leading-relaxed text-muted sm:text-lg">Hotels and condominium stays near the city's dining, shopping and downtown landmarks, recommended for guests attending the induction.</p>
        </Reveal>

        <div className="mt-12 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Accommodation type" className="flex flex-wrap gap-2">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
                className={`rounded-full border px-4 py-2 font-label text-[0.68rem] font-semibold uppercase tracking-[0.16em] transition-colors ${filter === k ? 'border-ivory bg-ivory text-midnight' : 'border-ivory/25 text-ivory/80 hover:border-teal/60 hover:text-ivory'}`}>
                {label} <span className={filter === k ? 'text-midnight/60' : 'text-ivory/45'}>({counts[k]})</span>
              </button>))}
          </div>
          <div className="relative w-full lg:max-w-sm">
            <label htmlFor="stay-search" className="sr-only">Search accommodations by name or location</label>
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="stay-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} autoComplete="off"
              placeholder="Name or area, e.g. Ecoland" className="input !pl-10 !pr-10" />
            {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-ivory/10 hover:text-ivory">×</button>}
          </div>
        </div>

        <p className="mt-5 text-sm text-muted" aria-live="polite">
          Showing {results.length} of {ACCOMMODATIONS.length} {results.length === 1 ? 'place' : 'places'}{q.trim() ? ` matching “${q.trim()}”` : ''}.
        </p>
        {showsCondos && (
          <p className="mt-3 flex gap-2 rounded-xl border border-glow/30 bg-glow/5 px-4 py-3 text-sm text-ivory/85">
            <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-glow" aria-hidden />
            <span><strong className="font-semibold text-ivory">Airbnb / Condominium:</strong> these are residential condominiums with independently hosted rental units, not hotels. {CONDO_NOTE}</span>
          </p>)}

        {results.length > 0 ? (
          <div className="mt-8 flex flex-wrap justify-center gap-6">
            {results.map((a, i) => <div key={a.id} className={CELL3}><AccommodationCard a={a} nearestToVenue={a.id === 'matina-enclaves'} delay={(i % 3) * 80} /></div>)}
          </div>
        ) : (
          <div className="card mt-8 !p-10 text-center">
            <p className="text-ivory">No accommodations match your search.</p>
            <button type="button" className="btn btn-ghost mt-5" onClick={() => { setQ(''); setFilter('all'); }}>Show all accommodations</button>
          </div>)}

        <p className="mx-auto mt-10 max-w-4xl text-center text-xs leading-relaxed text-muted">{ACCOMMODATION_DISCLAIMER}</p>
      </div>
    </section>
  );
}

function Discover() {
  return (
    <section id="discover-davao" aria-labelledby="discover-davao-title" className="scroll-mt-36 px-5 pt-24 sm:pt-28">
      <div className="mx-auto max-w-7xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Places to visit</p>
          <h2 id="discover-davao-title" className="mt-5 text-2xl font-light uppercase leading-snug tracking-[0.14em] text-ivory sm:text-[2.1rem]">Discover Davao</h2>
          <Ornament className="mt-6" />
          <p className="mt-6 text-base leading-relaxed text-muted sm:text-lg">From cultural landmarks to outdoor adventures, discover what makes Davao City worth exploring.</p>
        </Reveal>
        {(['Downtown', 'Outside the city centre'] as const).map((area) => {
          const list = DESTINATIONS.filter((d) => d.area === area);
          if (!list.length) return null;
          return (
            <div key={area} className="mt-12">
              <div className="flex items-center gap-4">
                <h3 className="font-label text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-ivory/70">{area === 'Downtown' ? 'In the city centre' : 'Worth the trip'}</h3>
                <span className="hairline flex-1" aria-hidden />
              </div>
              <div className="mt-6 flex flex-wrap justify-center gap-6">
                {list.map((d, i) => <div key={d.id} className={CELL3}><DestinationCard d={d} delay={(i % 3) * 70} /></div>)}
              </div>
            </div>);
        })}
        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-relaxed text-muted">
          Opening hours and admission fees change. Please confirm with each destination before your visit.
        </p>
      </div>
    </section>
  );
}

function Experiences() {
  return (
    <section id="food-and-experiences" aria-labelledby="food-title" className="scroll-mt-36 px-5 pt-24 sm:pt-28">
      <div className="mx-auto max-w-7xl">
        {EXPERIENCES.length > 0 ? (
          <>
            <SectionTitle eyebrow="Food, shopping & experiences" title={<span id="food-title">Taste of Davao</span>} />
            <div className="mt-12 flex flex-wrap justify-center gap-6">
              {EXPERIENCES.map((d, i) => <div key={d.id} className={CELL3}><DestinationCard d={d} delay={(i % 3) * 70} /></div>)}
            </div>
          </>
        ) : (
          <Reveal className="card deco-frame mx-auto max-w-4xl !p-8 text-center sm:!p-12">
            <p className="eyebrow">Food, shopping & experiences</p>
            <h2 id="food-title" className="mt-5 text-xl font-light uppercase tracking-[0.16em] text-ivory sm:text-2xl">Coming soon</h2>
            <p className="mx-auto mt-4 max-w-xl font-serif text-lg italic text-ivory/80">Our picks for where to eat, shop and unwind in Davao.</p>
            <ul className="mt-7 flex flex-wrap justify-center gap-2">
              {EXPERIENCE_CATEGORIES.map((c) => <li key={c} className="rounded-full border border-ivory/15 px-3.5 py-1.5 text-xs text-ivory/75">{c}</li>)}
            </ul>
          </Reveal>)}
      </div>
    </section>
  );
}

function PhotoCredits() {
  const photos = [
    { name: 'Explore Davao header', credit: EXPLORE_HERO.credit },
    ...[...ACCOMMODATIONS, ...DESTINATIONS, ...EXPERIENCES].map((x) => ({ name: x.name, credit: x.image?.credit })),
  ].filter((p): p is { name: string; credit: PhotoCredit } => Boolean(p.credit));
  return (
    <section aria-labelledby="credits-title" className="px-5 pt-16">
      <details className="mx-auto max-w-4xl rounded-2xl border border-ivory/10 px-5 py-4 text-xs text-muted">
        <summary id="credits-title" className="cursor-pointer font-label text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-ivory/70">Photo credits</summary>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {photos.map((p) => <li key={p.name}><span className="text-ivory/70">{p.name}</span>: <Credit c={p.credit} /></li>)}
        </ul>
        <p className="mt-3">Photos from Wikimedia Commons, used under their Creative Commons licences. Images have been resized and cropped.</p>
      </details>
    </section>
  );
}

export default function ExploreDavao() {
  const { hash } = useLocation();
  // Direct links like /explore-davao#discover-davao land on that section.
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 150);
    return () => clearTimeout(t);
  }, [hash]);
  return (<><Hero /><SectionNav /><WhereToStay /><Discover /><Experiences /><PhotoCredits /></>);
}
