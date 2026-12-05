import { Monogram, PageHero, Reveal, TentativeNote } from '../../components/site/ui';
import { BOARD, SITE, TBA, type BoardGroup, type BoardMember } from '../../content/site';

function Member({ m, size, delay = 0 }: { m: BoardMember; size: 'lg' | 'md'; delay?: number }) {
  const tba = m.name === TBA;
  return (
    <Reveal as="article" delay={delay} className="group text-center">
      <div className={`relative mx-auto aspect-[4/5] overflow-hidden rounded-xl border border-ivory/10 ${size === 'lg' ? 'max-w-[17rem]' : 'max-w-[13rem]'}`}>
        {m.photo ? <img src={m.photo} alt={m.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /> : <Monogram text={m.name} />}
      </div>
      <h3 className={`mt-5 font-display font-normal ${size === 'lg' ? 'text-xl' : 'text-base'} ${tba ? 'text-muted' : 'text-ivory'}`}>{m.name}</h3>
      <p className="mx-auto mt-2 max-w-[15rem] font-label text-[0.6rem] font-semibold uppercase leading-relaxed tracking-[0.24em] text-teal">{m.position}</p>
    </Reveal>
  );
}

/** Centred rows so partial rows stay balanced. */
function Row({ group, size, cols }: { group: BoardGroup; size: 'lg' | 'md'; cols: string }) {
  const people = BOARD.members.filter((m) => m.group === group);
  if (people.length === 0) return null;
  return (
    <div className="flex flex-wrap justify-center gap-x-8 gap-y-12">
      {people.map((m, i) => <div key={m.position} className={cols}><Member m={m} size={size} delay={(i % 4) * 90} /></div>)}
    </div>
  );
}

function Tier({ label }: { label: string }) {
  return (
    <div className="mb-10 mt-20 flex items-center justify-center gap-4" aria-hidden>
      <span className="hairline w-16 sm:w-32" /><span className="font-label text-[0.62rem] font-semibold uppercase tracking-[0.34em] text-ivory/60">{label}</span><span className="hairline w-16 sm:w-32" />
    </div>
  );
}

export default function Board() {
  return (
    <>
      <PageHero eyebrow={`${SITE.org} · ${SITE.year}`} title="Board of Directors"
        intro={`The leaders who will take their oath of office and serve ${SITE.org} through the ${SITE.year} JCI year.`}>
        {BOARD.tentative && <div className="mt-8"><TentativeNote>The 2027 Board will be announced soon.</TentativeNote></div>}
      </PageHero>
      <section className="px-5 pb-20 pt-6">
        <div className="mx-auto max-w-6xl">
          <Row group="president" size="lg" cols="w-full sm:w-[17rem]" />
          <Tier label="Executive Officers" />
          <Row group="officers" size="md" cols="w-[calc(50%-1rem)] sm:w-[13rem]" />
          <Tier label="Vice Presidents" />
          <Row group="vps" size="md" cols="w-[calc(50%-1rem)] sm:w-[13rem]" />
          <Tier label="Appointed Officers" />
          <Row group="appointed" size="md" cols="w-[calc(50%-1rem)] sm:w-[13rem]" />
        </div>
      </section>
    </>
  );
}
