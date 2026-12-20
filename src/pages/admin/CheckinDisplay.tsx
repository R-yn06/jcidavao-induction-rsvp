import { useEffect, useState } from 'react';
import Logo from '../../components/Logo';
import { hasRecentAdminVerification } from '../../lib/adminVerificationCache';
import { CHECKIN_CHANNEL, CHECKIN_EVENT, listenForLocalCheckinWelcome, readCheckinWelcome, type CheckinWelcome } from '../../lib/checkinRealtime';
import { configured, supabase } from '../../lib/supabase';
import { useAdmin } from '../../lib/useAdmin';
import { CallMarks, Ornament, Topo } from '../../components/site/ui';

type ChannelStatus = 'connecting' | 'connected' | 'error';

function DisplayShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-[100svh] overflow-hidden bg-night text-ivory">
      <div className="gala-bg absolute inset-0" aria-hidden />
      <Topo className="absolute inset-0 h-full w-full opacity-25" lines={18} />
      <div className="pointer-events-none absolute inset-5 border border-ivory/10 sm:inset-8" aria-hidden />
      <div className="pointer-events-none absolute inset-8 border border-teal/10 sm:inset-12" aria-hidden />
      {children}
    </main>
  );
}

function AccessMessage({ children }: { children: React.ReactNode }) {
  return (
    <DisplayShell>
      <section className="relative m-auto w-full max-w-xl px-8 py-16 text-center">
        <div className="flex justify-center"><Logo height={48} /></div>
        <Ornament className="mt-8" />
        <p className="mt-8 text-base leading-relaxed text-ivory/80" role="status">{children}</p>
        <a href="/admin" className="btn btn-ghost mt-8">Organizer sign in</a>
      </section>
    </DisplayShell>
  );
}

export default function CheckinDisplay() {
  const admin = useAdmin();
  const [networkOnline, setNetworkOnline] = useState(() => navigator.onLine);
  const [guest, setGuest] = useState<CheckinWelcome | null>(null);
  const [status, setStatus] = useState<ChannelStatus>('connecting');
  const adminSession = admin.loading ? null : admin.session;

  useEffect(() => {
    const updateNetworkStatus = () => setNetworkOnline(navigator.onLine);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    return () => {
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
    };
  }, []);

  const networkVerificationFailed = !admin.loading
    && Boolean(admin.error && /fetch|network|offline|timed out|timeout|load failed/i.test(admin.error));
  const recentCachedAdmin = !admin.loading
    && (!networkOnline || networkVerificationFailed)
    && Boolean(admin.session)
    && hasRecentAdminVerification(admin.session!.user.id);
  const isAdmin = !admin.loading && (admin.isAdmin || recentCachedAdmin);

  useEffect(() => {
    if (!isAdmin || !configured) return;
    let active = true;
    const channel = supabase.channel(CHECKIN_CHANNEL, { config: { private: true } })
      .on('broadcast', { event: CHECKIN_EVENT }, ({ payload }) => {
        const welcome = readCheckinWelcome(payload);
        if (welcome) setGuest(welcome);
      })
      .subscribe((next) => {
        if (!active) return;
        if (next === 'SUBSCRIBED') setStatus('connected');
        else if (next === 'CHANNEL_ERROR' || next === 'TIMED_OUT' || next === 'CLOSED') setStatus('error');
        else setStatus('connecting');
      });
    const stopLocalListener = listenForLocalCheckinWelcome(setGuest);
    return () => {
      active = false;
      stopLocalListener();
      void supabase.removeChannel(channel);
    };
  }, [isAdmin]);

  if (admin.loading) return <AccessMessage>Verifying organizer access…</AccessMessage>;
  if (!configured) return <AccessMessage>Supabase is not configured. This private welcome display cannot connect.</AccessMessage>;
  if (!admin.session || !isAdmin) return <AccessMessage>This display is available to signed-in event organizers only.</AccessMessage>;

  const organization = [guest?.org, guest?.grp && guest.grp !== guest.org ? guest.grp : null].filter(Boolean).join(' · ');
  const greeting = [guest?.attendee_position, guest?.attendee].filter(Boolean).join(' ');
  return (
    <DisplayShell>
      <div className="relative mx-auto flex min-h-[100svh] w-full max-w-7xl flex-col items-center justify-between px-6 py-8 text-center sm:px-12 sm:py-10 lg:px-16">
        <header className="flex flex-col items-center">
          <Logo height={44} />
          <p className="mt-4 max-w-[85vw] px-2 font-label text-[0.58rem] font-semibold uppercase tracking-[0.28em] text-teal sm:text-[0.66rem] sm:tracking-[0.35em]">
            79th Induction and Turnover Ceremonies
          </p>
        </header>

        <section className="deco-frame relative my-8 flex min-h-[52svh] w-full max-w-5xl flex-col items-center justify-center border border-ivory/10 bg-midnight/25 px-6 py-12 sm:my-10 sm:px-12 sm:py-16 lg:px-20" aria-live="polite">
          <CallMarks className="mb-7 scale-[0.8] sm:mb-9 sm:scale-90" />
          {guest ? (
            <>
              <h1 className="max-w-full break-words font-display text-[clamp(2.5rem,5.5vw,6.25rem)] font-light leading-[1.08] text-ivory">
                Welcome{greeting ? ', ' : ''}{greeting || ''}!
              </h1>
              <p className="mt-8 max-w-3xl text-base leading-relaxed text-ivory/75 sm:mt-10 sm:text-xl lg:text-2xl">
                We are delighted to have you with us this evening.
              </p>
              {organization && (
                <p className="mt-6 max-w-full break-words font-label text-xs font-medium uppercase leading-relaxed tracking-[0.16em] text-teal sm:text-sm sm:tracking-[0.2em] lg:text-base">
                  {organization}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="font-serif text-2xl italic leading-relaxed text-teal sm:text-3xl lg:text-4xl">
                An evening of oath, honour and fellowship
              </p>
              <h1 className="mt-8 max-w-3xl font-display text-3xl font-light leading-tight text-ivory sm:text-4xl lg:text-5xl">
                We look forward to welcoming our guests
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-ivory/70 sm:text-lg">
                Please join us as we celebrate fellowship and a new chapter of service.
              </p>
            </>
          )}
          <Ornament className="mt-10 sm:mt-12" />
        </section>

        <footer className="min-h-5 text-center" aria-live="polite">
          <p className="font-label text-[0.62rem] font-medium tracking-wide text-ivory/65">
            {networkOnline
              ? 'Local device · Scanner updates stay within this browser.'
              : 'Offline · Local-device mode — scanner updates stay within this browser.'}
          </p>
          {status === 'error' && (
            <p className="font-label text-[0.62rem] font-medium tracking-wide text-ivory/65" role="alert">
              Live greetings are temporarily unavailable.
            </p>
          )}
        </footer>
      </div>
    </DisplayShell>
  );
}
