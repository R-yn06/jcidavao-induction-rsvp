import { PageHero, Reveal, SectionTitle } from '../../components/site/ui';
import { QUILL, type QuillArticle } from '../../content/site';

function QuillMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden>
      <path d="M52 6C34 10 20 24 14 44l-4 12 9-8c16-4 28-16 33-42Z" stroke="#C9A24C" strokeWidth="1.4" />
      <path d="M14 44c8-10 18-20 32-30M22 36h10M26 30h10" stroke="#EAD9A8" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

function ArticleCard({ a, delay }: { a: QuillArticle; delay: number }) {
  const inner = (
    <>
      <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-ivory/10 bg-[linear-gradient(150deg,#204A91,#17133C)]">
        {a.cover ? <img src={a.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
          : <div className="flex h-full items-center justify-center"><QuillMark className="h-14 w-14 opacity-70" /></div>}
        {!a.url && <span className="absolute right-3 top-3 rounded-full border border-expedition/50 bg-night/80 px-3 py-1 font-label text-[0.6rem] tracking-[0.2em] text-ivory/80">COMING SOON</span>}
      </div>
      <p className="mt-5 font-label text-[0.65rem] tracking-[0.3em] text-teal">{a.kind.toUpperCase()}{a.date ? ` · ${a.date.toUpperCase()}` : ''}</p>
      <h3 className="mt-2 text-2xl leading-snug text-ivory transition-colors group-hover:text-teal">{a.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{a.excerpt}</p>
      {a.author && <p className="mt-3 text-xs italic text-ivory/60">By {a.author}</p>}
    </>
  );
  return (
    <Reveal as="article" delay={delay} className="group">
      {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer" className="block">{inner}</a> : inner}
    </Reveal>
  );
}

export default function Quill() {
  const f = QUILL.featured;
  return (
    <>
      <PageHero eyebrow="The Publication of JCI Davao" title="The Quill" intro={QUILL.about}>
        <QuillMark className="mx-auto mt-8 h-12 w-12" />
      </PageHero>

      <section className="px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <Reveal className="deco-frame grid overflow-hidden rounded-3xl border border-ivory/15 lg:grid-cols-2">
            <div className="relative min-h-[18rem] bg-[radial-gradient(circle_at_30%_30%,rgb(0_153_208/0.28),transparent_55%),linear-gradient(160deg,#204A91,#17133C_60%,#0A0920)]">
              {f.cover ? <img src={f.cover} alt="" className="absolute inset-0 h-full w-full object-cover" /> : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <QuillMark className="h-20 w-20" />
                  <p className="mt-4 font-label text-xs tracking-[0.5em] text-ivory/80">THE QUILL</p>
                </div>)}
            </div>
            <div className="flex flex-col justify-center p-8 sm:p-12">
              <p className="eyebrow">{f.kind}</p>
              <h2 className="mt-3 text-4xl leading-tight text-ivory sm:text-5xl">{f.title}</h2>
              <p className="mt-5 leading-relaxed text-muted">{f.excerpt}</p>
              {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-8 self-start">Read the issue</a>
                : <p className="mt-8 font-label text-xs tracking-[0.3em] text-ivory/80">COMING SOON</p>}
            </div>
          </Reveal>

          <div className="mt-24"><SectionTitle eyebrow="In this edition" title="Stories and features" /></div>
          <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {QUILL.articles.map((a, i) => <ArticleCard key={a.title} a={a} delay={i * 90} />)}
          </div>
        </div>
      </section>
    </>
  );
}
