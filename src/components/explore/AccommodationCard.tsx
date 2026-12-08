import { ACCOMMODATION_CATEGORIES, type Accommodation, type LinkKind, type ListingLink } from '../../content/explore';
import { Reveal } from '../site/ui';
import ExploreImage from './ExploreImage';
import { AmenityIcon, BuildingIcon, DirectionsIcon, ExternalIcon, HomeIcon, MailIcon, PhoneIcon, PinIcon } from './icons';

const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const;

const LABEL: Record<LinkKind, string> = {
  booking: 'Book now', contact: 'Contact & booking', website: 'Official website', 'booking-search': 'Search booking options',
  airbnb: 'View on Airbnb', 'airbnb-search': 'Search Airbnb stays', developer: 'Developer website',
};
/** Main button: hotels favour the booking provider or official site; condos favour Airbnb. */
const PRIORITY: Record<Accommodation['category'], LinkKind[]> = {
  hotel: ['booking', 'contact', 'website', 'booking-search'],
  condo: ['airbnb', 'airbnb-search', 'website', 'developer'],
};
function splitLinks(a: Accommodation): { primary?: ListingLink; rest: ListingLink[] } {
  const rank = (k: LinkKind) => { const i = PRIORITY[a.category].indexOf(k); return i === -1 ? 99 : i; };
  const sorted = [...a.links].sort((x, y) => rank(x.kind) - rank(y.kind));
  return { primary: sorted[0], rest: sorted.slice(1) };
}

/** "(082) 227-6436" → "+63822276436", "+63 917 305 8111" → "+639173058111". */
const telHref = (n: string) => { const d = n.replace(/[^\d+]/g, ''); return `tel:${d.startsWith('0') ? `+63${d.slice(1)}` : d}`; };

export default function AccommodationCard({ a, delay = 0, nearestToVenue = false }: { a: Accommodation; delay?: number; nearestToVenue?: boolean }) {
  const { primary, rest } = splitLinks(a);
  const cat = ACCOMMODATION_CATEGORIES[a.category];
  const label = (l: ListingLink) => l.label ?? LABEL[l.kind];
  return (
    <Reveal as="article" delay={delay} className="card group flex h-full flex-col overflow-hidden !p-0 transition-all duration-500 hover:-translate-y-1 hover:!border-teal/40">
      <div className="relative">
        <ExploreImage image={a.image} fallbackLabel={a.name}
          icon={a.category === 'hotel' ? <BuildingIcon className="h-9 w-9" /> : <HomeIcon className="h-9 w-9" />} />
        <span className={`absolute left-4 top-4 rounded-full border px-3 py-1 font-label text-[0.6rem] font-semibold uppercase tracking-[0.2em] backdrop-blur ${a.category === 'hotel' ? 'border-teal/50 bg-night/75 text-teal' : 'border-glow/50 bg-night/75 text-glow'}`}>
          {cat.short}</span>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <p className="font-label text-[0.6rem] font-semibold uppercase tracking-[0.26em] text-teal">{a.area}</p>
        <h3 className="mt-2 font-display text-lg font-medium leading-snug text-ivory">{a.name}</h3>
        {nearestToVenue && <p className="mt-2 font-label text-[0.58rem] font-semibold uppercase tracking-[0.16em] text-glow">Nearest to the event venue</p>}
        <p className="mt-3 text-sm leading-relaxed text-muted">{a.description}</p>
        <p className="mt-4 flex gap-2 text-sm text-ivory/80"><PinIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal" /><span>{a.address}</span></p>

        <div className="mt-5">
          <p className="font-label text-[0.58rem] font-semibold uppercase tracking-[0.26em] text-muted">{a.category === 'hotel' ? 'Facilities' : 'Property features'}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {a.amenities.map((m) => (
              <li key={m} className="flex items-center gap-1.5 rounded-full border border-ivory/10 bg-night/40 px-2.5 py-1 text-xs text-ivory/80">
                <AmenityIcon name={m} className="h-3.5 w-3.5 shrink-0 text-teal" />{m}</li>))}
          </ul>
        </div>

        {(a.phones.length > 0 || a.email) && (
          <ul className="mt-5 space-y-1.5 border-t border-ivory/10 pt-4 text-sm">
            {a.phones.map((p) => (
              <li key={p.number}><a href={telHref(p.number)} className="inline-flex items-center gap-2 text-ivory/85 hover:text-teal">
                <PhoneIcon className="h-3.5 w-3.5 text-teal" />{p.number}{p.label && <span className="text-xs text-muted">· {p.label}</span>}</a></li>))}
            {a.email && <li><a href={`mailto:${a.email}`} className="inline-flex items-center gap-2 break-all text-ivory/85 hover:text-teal">
              <MailIcon className="h-3.5 w-3.5 shrink-0 text-teal" />{a.email}</a></li>}
          </ul>)}

        <div className="mt-auto pt-6">
          <div className="flex flex-wrap gap-2">
            {primary && <a href={primary.url} {...EXTERNAL} className="btn btn-primary !px-5 !py-2.5" aria-label={`${label(primary)}: ${a.name} (opens in a new tab)`}>
              {label(primary)}<ExternalIcon className="ml-2 h-3.5 w-3.5" /></a>}
            <a href={a.mapsUrl} {...EXTERNAL} className="btn btn-ghost !px-5 !py-2.5" aria-label={`Get directions to ${a.name} (opens in a new tab)`}>
              <DirectionsIcon className="mr-2 h-3.5 w-3.5" />Get directions</a>
          </div>
          {rest.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {rest.map((l) => <a key={l.url} href={l.url} {...EXTERNAL} className="inline-flex items-center gap-1 text-teal underline-offset-2 hover:underline">
                {label(l)}<ExternalIcon className="h-3 w-3" /><span className="sr-only">(opens in a new tab)</span></a>)}
            </p>)}
        </div>
      </div>
    </Reveal>
  );
}
