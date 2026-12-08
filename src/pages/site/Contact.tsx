import { Link } from 'react-router-dom';
import Logo from '../../components/Logo';
import { Ornament, Reveal } from '../../components/site/ui';
import { SITE } from '../../content/site';

function ContactLink({ label, children, href, external = false }: {
  label: string; children: string; href: string; external?: boolean;
}) {
  return (
    <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}
      className="group flex min-w-0 items-center justify-between gap-4 border-b border-ivory/10 py-4 text-ivory/85 transition-colors hover:text-teal focus-visible:text-teal">
      <span className="font-label text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-teal">{label}</span>
      <span className="break-all text-right text-sm sm:text-base">{children}{external && <span className="sr-only"> (opens in a new tab)</span>}</span>
    </a>
  );
}

export default function Contact() {
  const c = SITE.contact;
  const vp = c.internationalism;
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="gala-bg absolute inset-0" />
        <div className="relative mx-auto max-w-4xl px-5 pb-12 pt-32 text-center sm:pb-16 sm:pt-40">
          <p className="eyebrow">JCI Davao · Frontier 79</p>
          <h1 className="mt-5 font-display text-3xl font-light uppercase tracking-[0.18em] text-ivory sm:text-5xl">Contact Us</h1>
          <Ornament className="mt-7" />
          <p className="mx-auto mt-6 max-w-xl font-serif text-xl italic leading-relaxed text-ivory/80 sm:text-2xl">
            Connect with our organizing team and the VP for Internationalism.
          </p>
        </div>
      </section>

      <section className="px-5 pb-20">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1.25fr_0.75fr] lg:items-start">
          <Reveal as="article" className="deco-frame card !p-7 sm:!p-10">
            <p className="eyebrow">Internationalism</p>
            <h2 className="mt-4 font-display text-lg font-light uppercase tracking-[0.16em] text-ivory sm:text-xl">{vp.position}</h2>
            <p className="mt-3 font-serif text-3xl italic leading-tight text-teal sm:text-4xl">{vp.name}</p>
            <div className="mt-6">
              <ContactLink label="Facebook" href={vp.facebook} external>Message Miguel on Facebook</ContactLink>
              <ContactLink label="Email" href={`mailto:${vp.email}`}>{vp.email}</ContactLink>
              <ContactLink label="Phone" href={`tel:${vp.phone}`}>{vp.phone}</ContactLink>
            </div>
          </Reveal>

          <Reveal as="section" delay={120} className="border-t border-ivory/15 pt-7 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="flex items-center gap-4">
              <Logo height={36} />
              <span className="h-8 w-px bg-ivory/20" aria-hidden />
              <p className="font-label text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-teal">JCI Davao</p>
            </div>
            <h2 className="mt-6 font-display text-lg font-light uppercase tracking-[0.16em] text-ivory">General enquiries</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">Contact JCI Davao through its existing public channels.</p>
            <div className="mt-3">
              {c.email && <ContactLink label="Email" href={`mailto:${c.email}`}>{c.email}</ContactLink>}
              {c.facebook && <ContactLink label="Facebook" href={c.facebook} external>JCI Davao on Facebook</ContactLink>}
              {c.instagram && <ContactLink label="Instagram" href={c.instagram} external>JCI Davao on Instagram</ContactLink>}
            </div>
          </Reveal>
        </div>
        <div className="mx-auto mt-14 max-w-5xl border-t border-ivory/10 pt-8 text-center">
          <p className="font-serif text-lg italic text-ivory/75">{SITE.eventName} · {SITE.year}</p>
          <Link to="/" className="mt-5 inline-flex font-label text-xs font-semibold uppercase tracking-[0.2em] text-teal underline-offset-4 hover:underline">Return to the event</Link>
        </div>
      </section>
    </>
  );
}
