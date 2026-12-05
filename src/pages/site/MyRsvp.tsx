import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmailVerify from '../../components/EmailVerify';
import { CallMarks, Ornament, Reveal } from '../../components/site/ui';
import { RSVP_PATH } from '../../config';
import { clearSession, getSession, type EmailSession } from '../../lib/emailSession';
import { fmtStamp } from '../../lib/format';
import { regionName } from '../../lib/regions';
import { supabase } from '../../lib/supabase';
import type { MyRsvp as Item } from '../../lib/types';

const STATUS: Record<string, [string, string]> = {
  pending: ['Awaiting approval', 'border-ivory/30 text-ivory/80'],
  approved: ['Confirmed · QR ticket sent', 'border-teal/60 text-teal'],
};

/** "My RSVP": verify your email, then see and open every RSVP made with it. */
export default function MyRsvp() {
  const [session, setSession] = useState<EmailSession | null>(getSession);
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (s: EmailSession) => {
    setError('');
    const { data, error: err } = await supabase.rpc('my_rsvps', { p_token: s.token });
    if (err) {
      if (err.message.includes('not_verified')) { await clearSession(); setSession(null); return; }
      setError('We could not load your RSVPs. Please try again.'); return;
    }
    setItems(((data as { rsvps: Item[] }).rsvps) ?? []);
  }, []);
  useEffect(() => { if (session) void load(session); }, [session, load]);

  async function signOut() { await clearSession(); setSession(null); setItems(null); }

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="gala-bg absolute inset-0" />
        <div className="relative mx-auto max-w-3xl px-5 pb-12 pt-28 text-center sm:pt-32">
          <Reveal><CallMarks /></Reveal>
          <Reveal delay={100}><p className="eyebrow mt-10 block">Your RSVP</p></Reveal>
          <Reveal delay={160}><h1 className="mt-5 text-3xl font-extralight uppercase tracking-[0.2em] text-ivory sm:text-5xl">My RSVP</h1></Reveal>
          <Reveal delay={220}><Ornament className="mt-7" />
            <p className="mx-auto mt-6 max-w-lg text-muted">View, edit or cancel your RSVP and travel details, whether you registered here or through an invitation link.</p></Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-2xl space-y-5 px-5">
        {!session ? (
          <EmailVerify title="Find my RSVP" intro="Enter the email you used to RSVP. We will send you a code; only someone with access to that inbox can open your RSVP." onVerified={setSession} />
        ) : (<>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal/40 bg-teal/10 px-5 py-3 text-sm">
            <span><span className="text-teal">✓ Verified</span> <span className="text-ivory">{session.email}</span></span>
            <button className="text-xs text-teal underline" onClick={signOut}>Sign out on this device</button>
          </div>
          {error && <p className="card text-red-700" role="alert">{error}</p>}
          {items === null && !error && <p className="card text-center text-muted">Loading…</p>}
          {items && items.length === 0 && (
            <div className="card deco-frame !p-10 text-center">
              <h2 className="text-xl font-light uppercase tracking-[0.16em] text-ivory">No RSVP found</h2>
              <p className="mx-auto mt-3 max-w-md text-muted">There is no active RSVP for {session.email}. If you were invited, ask your contact person which email they used, or RSVP now.</p>
              <Link to={RSVP_PATH} className="btn btn-primary mt-7">RSVP</Link>
            </div>)}
          {items?.map((r) => {
            const page = r.invitation && r.code ? `/invite#invitation=${r.invitation}&code=${r.code}` : null;
            const [label, tone] = STATUS[r.status] ?? [r.status, 'border-line text-muted'];
            return (
              <article key={r.reference} className="card deco-frame !p-6 sm:!p-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-label text-[0.62rem] font-semibold uppercase tracking-[0.28em] text-teal">{r.is_public ? 'Public RSVP' : `Invitation · ${r.group_name}`}</p>
                    <h2 className="mt-2 font-display text-xl text-ivory">{r.name}</h2>
                    <p className="text-sm text-muted">{r.position} · {r.chapter}{r.region ? ` · ${regionName(r.region)}` : ''}</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs ${tone}`}>{r.checked_in ? 'Checked in' : label}</span>
                </div>
                <p className="mt-3 text-xs text-muted">Reference <span className="font-mono text-ivory/80">{r.reference}</span> · {fmtStamp(r.created_at)}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  {page ? (<>
                    <a href={page} className="btn btn-primary">{r.is_public ? 'View or edit my RSVP' : 'Open my invitation'}</a>
                    {r.travel && <a href={page.replace('/invite#', '/invite?section=travel#')} className="btn btn-ghost">Flights &amp; accommodation</a>}
                  </>) : <p className="text-sm text-muted">To change this RSVP, please contact JCI Davao.</p>}
                </div>
              </article>);
          })}
          <p className="pt-2 text-center text-xs text-muted">For your privacy, this device stays signed in for up to 30 days. Sign out when using a shared device.</p>
        </>)}
      </section>
    </>
  );
}
