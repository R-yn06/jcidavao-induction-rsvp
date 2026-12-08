import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { FULL_SITE, RSVP_PATH } from '../../config';
import { SITE } from '../../content/site';
import Logo from '../Logo';
import TopoField from './TopoField';
import { Ornament } from './ui';

export const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/event', label: 'The Event' },
  { to: '/program', label: 'Program' },
  { to: '/board', label: 'Board 2027' },
  { to: '/induction-projects', label: 'Induction Projects' },
  { to: '/quill', label: 'The Quill' },
  { to: '/explore-davao', label: 'Explore Davao' },
];

function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', esc); };
  }, [open]);

  const onRsvp = pathname === RSVP_PATH;
  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-all duration-500 ${scrolled || open ? 'border-b border-ivory/10 bg-night/85 backdrop-blur-xl' : 'bg-transparent'}`}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:py-4">
        <Link to="/" className="shrink-0" aria-label={`${SITE.org} home`}><Logo height={scrolled ? 34 : 40} /></Link>
        {FULL_SITE && (
          <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>{n.label}</NavLink>)}
          </nav>
        )}
        <div className="flex items-center gap-3">
          {pathname !== '/my-rsvp' && <Link to="/my-rsvp" className="nav-link hidden sm:inline">My RSVP</Link>}
          {!onRsvp && <Link to={RSVP_PATH} className="btn btn-primary !px-5 !py-2 text-xs sm:text-sm">RSVP</Link>}
          {FULL_SITE && (
            <button className="flex h-10 w-10 items-center justify-center rounded-full border border-ivory/30 text-ivory lg:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                {open ? <path d="M3 3l12 12M15 3L3 15" /> : <path d="M2 5h14M2 9h14M2 13h14" />}
              </svg>
            </button>
          )}
        </div>
      </div>
      {FULL_SITE && open && (
        <nav id="mobile-menu" aria-label="Mobile" className="h-[calc(100dvh-64px)] overflow-y-auto border-t border-ivory/10 bg-night/95 px-6 pb-10 pt-8 lg:hidden">
          <ul className="space-y-1 text-center">
            {[...NAV, { to: RSVP_PATH, label: 'RSVP', end: true }, { to: '/my-rsvp', label: 'My RSVP', end: true }].map((n) => (
              <li key={n.to + n.label}>
                <NavLink to={n.to} end={n.end} className={({ isActive }) => `block py-3 font-display text-xl font-light uppercase tracking-[0.22em] ${isActive ? 'text-teal' : 'text-ivory/85'}`}>{n.label}</NavLink>
              </li>))}
          </ul>
          <Ornament className="mt-8" />
          <p className="mt-6 text-center font-label text-xs font-semibold tracking-[0.3em] text-teal">{SITE.yearRoman}</p>
        </nav>
      )}
    </header>
  );
}

function ContactCta() {
  return (
    <section aria-labelledby="contact-cta-title" className="px-5 pt-20">
      <div className="deco-frame relative mx-auto max-w-4xl overflow-hidden rounded-2xl border border-ivory/10 px-6 py-12 text-center sm:px-12 sm:py-14">
        <div className="gala-bg absolute inset-0" aria-hidden />
        <div className="relative">
          <p className="eyebrow">JCI Davao</p>
          <h2 id="contact-cta-title" className="mt-4 font-display text-xl font-light uppercase tracking-[0.16em] text-ivory sm:text-2xl">Questions about the evening?</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted">Our organizing team is happy to help. Get in touch with us before the event.</p>
          <Link to="/contact" className="btn btn-primary mt-7">Contact Us</Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const c = SITE.contact;
  return (
    <footer className="relative z-10 mt-24 border-t border-ivory/10 bg-night/80 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-5 py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-4">
            <Logo height={44} />
            <p className="max-w-sm font-serif text-xl italic leading-snug text-ivory/80">{SITE.tagline}.</p>
            <p className="max-w-sm text-sm leading-relaxed text-muted">{SITE.org} {SITE.eventName} {SITE.year}.</p>
          </div>
          {FULL_SITE ? (
            <nav aria-label="Footer">
              <p className="eyebrow">Explore</p>
              <ul className="mt-4 space-y-2 text-sm">
                {[...NAV, { to: '/rsvp', label: 'RSVP' }].map((n) => <li key={n.to}><Link to={n.to} className="text-ink/75 hover:text-teal">{n.label}</Link></li>)}
              </ul>
            </nav>
          ) : <div className="hidden md:block" />}
          <div>
            <p className="eyebrow">Contact</p>
            <ul className="mt-4 space-y-2 text-sm text-ink/75">
              {c.email && <li><a className="hover:text-teal" href={`mailto:${c.email}`}>{c.email}</a></li>}
              {c.facebook && <li><a className="hover:text-teal" href={c.facebook} target="_blank" rel="noopener noreferrer">Facebook</a></li>}
              {c.instagram && <li><a className="hover:text-teal" href={c.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></li>}
              {!c.email && !c.facebook && !c.instagram && <li>Reach us through your Local Organization or contact person.</li>}
              <li><Link to="/my-rsvp" className="hover:text-teal">My RSVP: view or edit your RSVP</Link></li>
              <li className="pt-2"><Link to="/admin" className="text-xs text-muted hover:text-teal">Organizer sign in</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center gap-3 border-t border-ivory/10 pt-8 text-center text-xs text-muted sm:flex-row sm:justify-between">
          <span>© {SITE.year} {SITE.org}. A Local Organization of JCI Philippines.</span>
          <a className="hover:text-teal" href="https://ryanpierre.me" target="_blank" rel="noopener noreferrer">Developed by: ryanpierre.me</a>
          <span className="font-label tracking-[0.3em] text-teal">{SITE.yearRoman}</span>
        </div>
      </div>
    </footer>
  );
}

/** Public site shell (dark gala theme). */
export default function SiteLayout() {
  const { pathname, hash } = useLocation();
  useEffect(() => { if (!hash) window.scrollTo({ top: 0 }); }, [pathname, hash]);
  return (
    <div className="relative flex min-h-screen flex-col bg-mist">
      <TopoField />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-night focus:px-4 focus:py-2">Skip to content</a>
      <Header />
      <main id="main" className="relative z-10 flex-1"><Outlet /></main>
      {pathname !== '/contact' && <ContactCta />}
      <Footer />
    </div>
  );
}
