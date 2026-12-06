import type { Destination } from '../../content/explore';
import { Reveal } from '../site/ui';
import ExploreImage from './ExploreImage';
import { ClockIcon, DirectionsIcon, ExternalIcon, LandmarkIcon, PinIcon, TicketIcon } from './icons';

const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** A place to visit. Hours and admission show only when verified; otherwise visitors are asked to check. */
export default function DestinationCard({ d, delay = 0 }: { d: Destination; delay?: number }) {
  return (
    <Reveal as="article" delay={delay} className="card group flex h-full flex-col overflow-hidden !p-0 transition-all duration-500 hover:-translate-y-1 hover:!border-teal/40">
      <div className="relative">
        <ExploreImage image={d.image} fallbackLabel={d.name} icon={<LandmarkIcon className="h-9 w-9" />} />
        <span className="absolute left-4 top-4 rounded-full border border-ivory/20 bg-night/75 px-3 py-1 font-label text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-ivory backdrop-blur">{d.category}</span>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <p className="font-label text-[0.6rem] font-semibold uppercase tracking-[0.26em] text-teal">{d.area}</p>
        <h3 className="mt-2 font-display text-lg font-medium leading-snug text-ivory">{d.name}</h3>
        <p className="mt-3 text-sm leading-relaxed text-muted">{d.description}</p>
        <p className="mt-4 flex gap-2 text-sm text-ivory/80"><PinIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal" /><span>{d.address}</span></p>

        {d.activities.length > 0 && (
          <div className="mt-4">
            <p className="sr-only">Suggested activities</p>
            <ul className="flex flex-wrap gap-1.5">
              {d.activities.map((a) => <li key={a} className="rounded-full border border-ivory/10 bg-night/40 px-2.5 py-1 text-xs text-ivory/80">{a}</li>)}
            </ul>
          </div>)}

        <dl className="mt-5 grid gap-2 border-t border-ivory/10 pt-4 text-xs">
          <div className="flex gap-2"><dt className="flex items-center gap-1.5 text-muted"><ClockIcon className="h-3.5 w-3.5" />Hours</dt>
            <dd className={d.hours ? 'text-ivory/85' : 'text-muted'}>{d.hours ?? 'Please check before visiting'}</dd></div>
          <div className="flex gap-2"><dt className="flex items-center gap-1.5 text-muted"><TicketIcon className="h-3.5 w-3.5" />Admission</dt>
            <dd className={d.admission ? 'text-ivory/85' : 'text-muted'}>{d.admission ?? 'Please check before visiting'}</dd></div>
        </dl>

        <div className="mt-auto flex flex-wrap gap-2 pt-6">
          <a href={d.mapsUrl} {...EXTERNAL} className="btn btn-primary !px-5 !py-2.5" aria-label={`Get directions to ${d.name} (opens in a new tab)`}>
            <DirectionsIcon className="mr-2 h-3.5 w-3.5" />Get directions</a>
          {d.website && <a href={d.website} {...EXTERNAL} className="btn btn-ghost !px-5 !py-2.5" aria-label={`${d.name} website (opens in a new tab)`}>
            Website<ExternalIcon className="ml-2 h-3.5 w-3.5" /></a>}
        </div>
      </div>
    </Reveal>
  );
}
