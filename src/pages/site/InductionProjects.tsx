import { Link } from 'react-router-dom';
import { PageHero, Reveal } from '../../components/site/ui';
import { RSVP_PATH } from '../../config';

export default function InductionProjects() {
  return (
    <>
      <PageHero eyebrow="Induction Projects" title="Induction Projects" />
      <section className="px-5 pb-20 pt-4">
        <Reveal className="card deco-frame mx-auto max-w-2xl !p-10 text-center sm:!p-14">
          <p className="eyebrow">Induction Projects</p>
          <h2 className="mt-5 text-2xl font-extralight uppercase tracking-[0.2em] text-ivory sm:text-3xl">To be announced</h2>
          <p className="mx-auto mt-5 max-w-md font-serif text-xl italic leading-snug text-ivory/85 sm:text-2xl">Details coming very soon!</p>
          <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-muted">The induction projects will be posted here once they are finalized.</p>
          <Link to={RSVP_PATH} className="btn btn-primary mt-9 !px-10 !py-3.5">Reserve your seat</Link>
        </Reveal>
      </section>
    </>
  );
}
