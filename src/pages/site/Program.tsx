import { Link } from 'react-router-dom';
import { PageHero, Reveal, TentativeNote } from '../../components/site/ui';
import { RSVP_PATH } from '../../config';
import { PROGRAM, TBA } from '../../content/site';

export default function Program() {
  if (!PROGRAM.announced) {
    return (
      <>
        <PageHero eyebrow="Order of the Evening" title="Program Flow" />
        <section className="px-5 pb-20 pt-4">
          <Reveal className="card deco-frame mx-auto max-w-2xl !p-10 text-center sm:!p-14">
            <p className="eyebrow">Program</p>
            <h2 className="mt-5 text-2xl font-extralight uppercase tracking-[0.2em] text-ivory sm:text-3xl">To be announced</h2>
            <p className="mx-auto mt-5 max-w-md font-serif text-xl italic leading-snug text-ivory/85 sm:text-2xl">Details coming very soon!</p>
            <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-muted">The full order of the evening will be posted here once it is finalized.</p>
            <Link to={RSVP_PATH} className="btn btn-primary mt-9 !px-10 !py-3.5">Reserve your seat</Link>
          </Reveal>
        </section>
      </>
    );
  }
  return (
    <>
      <PageHero eyebrow="Order of the Evening" title="Program Flow"
        intro="From the first toast to the passing of the gavel, here is how the evening unfolds.">
        {PROGRAM.tentative && <div className="mt-8"><TentativeNote>Tentative program. Times and segments will be confirmed.</TentativeNote></div>}
      </PageHero>

      <section className="px-5 py-20">
        <div className="mx-auto max-w-4xl space-y-20">
          {PROGRAM.parts.map((part) => (
            <div key={part.part}>
              <Reveal className="text-center">
                <p className="font-label text-xs tracking-[0.45em] text-teal">{part.part.toUpperCase()}</p>
                <h2 className="mt-2 text-3xl text-ivory sm:text-4xl">{part.title}</h2>
                <div className="hairline mx-auto mt-5 w-40" />
              </Reveal>
              <ol className="mt-10 overflow-hidden rounded-3xl border border-ivory/10 bg-midnight/40">
                {part.items.map((it, i) => (
                  <Reveal as="li" key={it.title} delay={i * 50}
                    className="grid items-baseline gap-1 border-b border-ivory/10 px-6 py-5 last:border-b-0 sm:grid-cols-[8rem_1fr] sm:gap-6 sm:px-8">
                    <span className={`font-label text-xs tracking-[0.2em] ${it.time === TBA ? 'text-muted' : 'text-teal'}`}>{it.time === TBA ? 'TIME TBA' : it.time}</span>
                    <div>
                      <h3 className="text-lg text-ivory sm:text-xl">{it.title}</h3>
                      {it.text && <p className="mt-1 text-sm text-muted">{it.text}</p>}
                    </div>
                  </Reveal>))}
              </ol>
            </div>))}
        </div>
        <Reveal className="mt-20 text-center">
          <Link to={RSVP_PATH} className="btn btn-primary !px-10 !py-3.5">Reserve your seat</Link>
        </Reveal>
      </section>
    </>
  );
}
