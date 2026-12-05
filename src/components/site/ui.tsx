import { useEffect, useRef, useState, type ReactNode } from 'react';

/*
 * Graphic language from the JCI Davao 2027 "Frontier 79" brand book:
 * topographic contours, direction slashes, peaks, the guiding star, and frame corners.
 */

/** Fades children in when scrolled into view. */
export function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }: {
  children: ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' | 'article';
}) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setShown(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} className={`reveal ${shown ? 'is-visible' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  );
}

/** The guiding star from the Frontier 79 mark (eight points, long cardinal rays). */
export function Star({ className = '', gradient = 'sunrise' }: { className?: string; gradient?: 'sunrise' | 'ivory' }) {
  const id = `star-${gradient}`;
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {gradient === 'sunrise'
            ? <><stop offset="0" stopColor="#F2C500" /><stop offset="1" stopColor="#F58A20" /></>
            : <><stop offset="0" stopColor="#F5F2EA" /><stop offset="1" stopColor="#5BB9B5" /></>}
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M50 0 L54 44 L100 50 L54 56 L50 100 L46 56 L0 50 L46 44 Z" />
      <path fill={`url(#${id})`} opacity=".85" d="M50 50 L74 26 L55.5 51.5 Z M50 50 L74 74 L48.5 55.5 Z M50 50 L26 74 L44.5 48.5 Z M50 50 L26 26 L51.5 44.5 Z" />
    </svg>
  );
}

/** Divider: hairlines with the guiding star. */
export function Ornament({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-4 ${className}`} aria-hidden>
      <span className="hairline w-16 sm:w-28" />
      <Star className="h-5 w-5" />
      <span className="hairline w-16 sm:w-28" />
    </div>
  );
}

export function SectionTitle({ eyebrow, title, intro, align = 'center' }: {
  eyebrow?: string; title: ReactNode; intro?: ReactNode; align?: 'center' | 'left';
}) {
  const center = align === 'center';
  return (
    <Reveal className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="mt-5 text-2xl font-light uppercase leading-snug tracking-[0.14em] text-ivory sm:text-[2.1rem]">{title}</h2>
      {center ? <Ornament className="mt-6" /> : <div className="hairline mt-6 w-24 !bg-gradient-to-r !from-teal/70 !to-transparent" />}
      {intro && <p className={`mt-6 text-base leading-relaxed text-muted sm:text-lg ${center ? '' : 'max-w-xl'}`}>{intro}</p>}
    </Reveal>
  );
}

/**
 * Topographic contour lines (brand "topographic pattern system").
 * Deterministic so server and client renders match.
 */
export function Topo({ className = '', lines = 16, tone = 'blue' }: { className?: string; lines?: number; tone?: 'blue' | 'sunrise' }) {
  const W = 1200, H = 600;
  const paths = Array.from({ length: lines }, (_, i) => {
    const base = 40 + (i * (H - 80)) / (lines - 1);
    const a1 = 26 + (i % 5) * 6, a2 = 14 + (i % 3) * 7, ph = i * 0.55;
    const pts: string[] = [];
    for (let x = -20; x <= W + 20; x += 24) {
      const y = base + a1 * Math.sin(x / 190 + ph) + a2 * Math.sin(x / 83 - ph * 1.7) + 10 * Math.sin(x / 41 + i);
      pts.push(`${x === -20 ? 'M' : 'L'}${x} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  });
  const stops = tone === 'blue'
    ? [['#0099D0', 0.55], ['#5BB9B5', 0.35], ['#204A91', 0.5]]
    : [['#F58A20', 0.5], ['#F2C500', 0.35], ['#F58A20', 0.45]];
  return (
    <svg className={`pointer-events-none ${className}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`topo-${tone}`} x1="0" x2="1">
          {stops.map(([c, o], i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={c as string} stopOpacity={o as number} />)}
        </linearGradient>
      </defs>
      <g className="animate-drift" stroke={`url(#topo-${tone})`} strokeWidth="1">
        {paths.map((d, i) => <path key={i} d={d} strokeOpacity={i % 4 === 0 ? 0.9 : 0.45} strokeWidth={i % 4 === 0 ? 1.2 : 0.8} />)}
      </g>
    </svg>
  );
}

/** The 2027 marks (white, transparent background) shown minimally above the invitation. */
export function CallMarks({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-5 sm:gap-7 ${className}`}>
      <img src="/brand/frontier79-white.png" alt="Frontier 79" className="h-14 w-auto opacity-90 sm:h-[4.5rem]" />
      <span className="h-10 w-px bg-ivory/25 sm:h-14" aria-hidden />
      <img src="/brand/ourman-white.png" alt="OurMan" className="h-12 w-auto opacity-90 sm:h-16" />
    </div>
  );
}

/** Inner-page hero. */
export function PageHero({ eyebrow, title, intro, children }: { eyebrow: string; title: ReactNode; intro?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden">
      <div className="gala-bg absolute inset-0" />
      <div className="relative mx-auto max-w-4xl px-5 pb-20 pt-32 text-center sm:pb-24 sm:pt-40">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-6 text-3xl font-light uppercase leading-[1.15] tracking-[0.16em] text-ivory sm:text-5xl">{title}</h1>
        <Ornament className="mt-8" />
        {intro && <p className="mx-auto mt-7 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export function TentativeNote({ children = 'Details are tentative and will be confirmed by the organizing committee.' }: { children?: ReactNode }) {
  return (
    <p className="mx-auto flex max-w-fit items-center gap-2 rounded-full border border-ivory/15 bg-midnight/50 px-4 py-1.5 text-xs text-ivory/80">
      <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-hidden />{children}
    </p>
  );
}

/** Live countdown to the event start. Renders nothing until a date is set. */
export function Countdown({ to }: { to: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!to) return null;
  const diff = new Date(to).getTime() - now;
  if (Number.isNaN(diff)) return null;
  if (diff <= 0) return <p className="font-label text-sm font-semibold uppercase tracking-[0.3em] text-glow">The evening has begun</p>;
  const parts: [number, string][] = [
    [Math.floor(diff / 86_400_000), 'Days'], [Math.floor(diff / 3_600_000) % 24, 'Hours'],
    [Math.floor(diff / 60_000) % 60, 'Minutes'], [Math.floor(diff / 1000) % 60, 'Seconds'],
  ];
  return (
    <div className="flex justify-center gap-3 sm:gap-4" role="timer" aria-label="Time until the event">
      {parts.map(([n, l]) => (
        <div key={l} className="w-[4.4rem] text-center sm:w-24">
          <div className="pb-2 font-display text-3xl font-extralight tabular-nums text-ivory sm:text-5xl">{String(n).padStart(2, '0')}</div>
          <div className="hairline mx-auto w-10" />
          <div className="pt-2 font-label text-[0.5rem] font-semibold uppercase tracking-[0.14em] text-teal sm:text-[0.62rem] sm:tracking-[0.22em]">{l}</div>
        </div>))}
    </div>
  );
}

/** Placeholder for people without a photo. */
export function Monogram({ text }: { text: string }) {
  const tba = text === 'To be announced';
  const initials = tba ? '' : text.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[linear-gradient(160deg,#204A91,#17133C_55%,#0A0920)]">
      <Topo className="absolute inset-0 h-full w-full opacity-40" lines={10} />
      {tba ? <Star className="relative h-12 w-12 opacity-90" /> : <span className="relative font-display text-3xl font-light tracking-[0.2em] text-ivory">{initials}</span>}
    </div>
  );
}
