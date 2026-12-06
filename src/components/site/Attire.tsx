import { SITE } from '../../content/site';

/** Dress code: a small label (Men / Women) above each attire. `center` matches the facts strip, `left` the details table. */
export default function Attire({ align = 'center' }: { align?: 'center' | 'left' }) {
  return (
    <div className={`flex flex-wrap gap-x-8 gap-y-3 ${align === 'center' ? 'justify-center' : ''}`}>
      {SITE.attire.map((a) => (
        <div key={a.who} className={align === 'center' ? 'text-center' : ''}>
          <div className="font-label text-[0.58rem] font-semibold uppercase tracking-[0.3em] text-muted">{a.who}</div>
          <div className={align === 'center'
            ? 'mt-1 font-display text-base font-light uppercase tracking-[0.12em] text-ivory'
            : 'mt-0.5 font-display text-lg font-medium text-ivory'}>{a.what}</div>
        </div>))}
    </div>
  );
}
