import { useState, type ReactNode } from 'react';
import type { ListingImage } from '../../content/explore';
import { Topo } from '../site/ui';

/**
 * Card photo with a fixed 16:10 frame, a shimmer while loading, and a branded fallback
 * (topographic pattern + icon) when there is no photo or it fails to load.
 */
export default function ExploreImage({ image, fallbackLabel, icon, className = '' }: {
  image?: ListingImage; fallbackLabel: string; icon: ReactNode; className?: string;
}) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>(image ? 'loading' : 'failed');
  const showFallback = state === 'failed';
  return (
    <div className={`relative aspect-[16/10] overflow-hidden bg-[linear-gradient(150deg,#204A91,#17133C_60%,#0A0920)] ${className}`}>
      {state === 'loading' && <div className="absolute inset-0 animate-pulse bg-ivory/5" aria-hidden />}
      {image && !showFallback && (
        <img src={image.src} srcSet={image.srcSet} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          alt={image.alt} loading="lazy" decoding="async"
          onLoad={() => setState('loaded')} onError={() => setState('failed')}
          className={`h-full w-full object-cover transition-all duration-700 group-hover:scale-[1.04] ${state === 'loaded' ? 'opacity-100' : 'opacity-0'}`} />)}
      {showFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-ivory/80" role="img" aria-label={`${fallbackLabel} (no photo available)`}>
          <Topo className="absolute inset-0 h-full w-full opacity-40" lines={10} />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-ivory/20 bg-night/40 text-teal">{icon}</span>
          <span className="relative mt-3 px-6 text-center font-label text-[0.6rem] font-semibold uppercase tracking-[0.26em] text-ivory/60">Photo coming soon</span>
        </div>)}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-night/60 to-transparent" aria-hidden />
    </div>
  );
}
