import { FormEvent, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Logo from '../../components/Logo';
import { supabase } from '../../lib/supabase';
import { useAdmin } from '../../lib/useAdmin';

function Login({ notAdmin, checkError }: { notAdmin: boolean; checkError?: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) });
    setBusy(false);
    if (err) setError('Invalid email or password.');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy px-5">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><Logo height={48} /></div>
        <form onSubmit={submit} className="card space-y-4">
          <div><p className="eyebrow">Organizers only</p><h1 className="mt-1 text-xl">Admin sign in</h1></div>
          {notAdmin && (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {checkError ? `Could not check admin access: ${checkError}` : 'This account does not have admin access.'}{' '}
              <button type="button" className="underline" onClick={() => supabase.auth.signOut()}>Sign out</button>
            </p>
          )}
          <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" className="input" required autoComplete="username" /></div>
          <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" className="input" required autoComplete="current-password" /></div>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}

const tab = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-semibold ${isActive ? 'bg-white/15 text-white' : 'text-white/70 hover:text-white'}`;

/** The admin panel keeps the light theme; the public site uses the dark "gala" theme. */
function useLightTheme() {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('gala');
    return () => html.classList.add('gala');
  }, []);
}

export default function AdminLayout() {
  useLightTheme();
  const state = useAdmin();
  if (state.loading) return <div className="flex min-h-screen items-center justify-center text-muted">Loading…</div>;
  if (!state.session || !state.isAdmin) return <Login notAdmin={Boolean(state.session)} checkError={state.error} />;

  return (
    <>
      <header className="border-b border-white/10 bg-navy">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-wrap items-center gap-6">
            <Logo height={34} />
            <nav className="flex flex-wrap gap-1" aria-label="Admin">
              <NavLink to="/admin" end className={tab}>Dashboard</NavLink>
              <NavLink to="/admin/invitations" className={tab}>Invitations</NavLink>
              <NavLink to="/admin/reservations" className={tab}>Reservations</NavLink>
              <NavLink to="/admin/chapters" className={tab}>Chapters</NavLink>
              <NavLink to="/admin/travel" className={tab}>Travel</NavLink>
              <NavLink to="/admin/checkin" className={tab}>Check-in</NavLink>
            </nav>
          </div>
          <button className="text-sm text-white/70 hover:text-white" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8"><Outlet /></main>
    </>
  );
}
