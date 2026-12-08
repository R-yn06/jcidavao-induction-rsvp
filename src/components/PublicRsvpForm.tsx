import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clearSession, getSession, type EmailSession } from '../lib/emailSession';
import { DAVAO_REGION, isTravelling, REGIONS } from '../lib/regions';
import { supabase } from '../lib/supabase';
import type { PublicChapter } from '../lib/types';
import ChapterSelect from './ChapterSelect';
import EmailVerify from './EmailVerify';
import { Ornament } from './site/ui';

const ERRORS: Record<string, string> = {
  not_verified: 'Your email verification expired. Please verify your email again.',
  already_rsvped: 'This email already has an RSVP. Open My RSVP to view or edit it.',
  rsvp_closed: 'RSVPs are currently closed.',
  full: 'Sorry, all seats are taken.',
  invalid_name: 'Please enter your full name.',
  invalid_position: 'Please enter your position.',
  invalid_chapter: 'Please choose or type your chapter.',
  invalid_region: 'Please choose your region.',
  invalid_mobile: 'Please enter a valid mobile number, e.g. 0917 123 4567.',
  invalid_messenger: 'The Messenger link should start with https://, e.g. https://m.me/yourname.',
};
const errorText = (raw: string) => Object.entries(ERRORS).find(([k]) => raw.includes(k))?.[1] ?? 'Something went wrong. Please try again.';

interface Done { reference: string; email: string; shortCode: string; travel: boolean }

/** Public RSVP: verify email, then the same details as invitation links. */
export default function PublicRsvpForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [session, setSession] = useState<EmailSession | null>(getSession);
  const [chapters, setChapters] = useState<PublicChapter[]>([]);
  const [region, setRegion] = useState(DAVAO_REGION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => { supabase.rpc('public_chapters').then(({ data }) => setChapters((data ?? []) as PublicChapter[])); }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!session) return;
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('submit_public_rsvp', {
      p_token: session.token, p_name: String(f.get('name')), p_position: String(f.get('position')),
      p_chapter: String(f.get('chapter') ?? ''), p_chapter_id: String(f.get('chapter_id') ?? '') || null,
      p_region: region, p_mobile: String(f.get('mobile')), p_messenger: String(f.get('messenger') ?? ''),
    });
    setBusy(false);
    if (err) {
      if (err.message.includes('not_verified')) { await clearSession(); setSession(null); }
      setError(errorText(err.message)); return;
    }
    const r = data as { reference: string; short_code: string; travel: boolean };
    setDone({ reference: r.reference, shortCode: r.short_code, travel: r.travel, email: session.email });
    onSubmitted();
    document.getElementById('rsvp')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (done) {
    const page = `/i/${done.shortCode}`;
    return (
      <div className="card deco-frame !p-10 text-center" role="status">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-teal/60 text-2xl text-teal">✓</span>
        <h2 className="mt-5 text-2xl font-light uppercase tracking-[0.18em] text-ivory">RSVP received</h2>
        <p className="mx-auto mt-4 max-w-md leading-relaxed text-muted">
          Your reference is <strong className="text-teal">{done.reference}</strong>. Once the organizers approve it, your QR code ticket will be sent to{' '}
          <strong className="text-teal">{done.email}</strong>.
        </p>
        {done.travel && <p className="mx-auto mt-4 max-w-md text-sm text-ivory/85">Travelling to Davao? Add your flights and where you will stay so our hospitality team can welcome you.</p>}
        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a href={done.travel ? `${page}?section=travel` : page} className="btn btn-primary">{done.travel ? 'Add flights and accommodation' : 'View my RSVP'}</a>
          <Link to="/my-rsvp" className="btn btn-ghost">My RSVP</Link>
        </div>
        <Ornament className="mt-8" />
        <p className="mt-6 text-sm text-muted">You can come back any time through <strong className="text-ivory/85">My RSVP</strong> to edit your details.</p>
      </div>
    );
  }

  if (!session) {
    return <EmailVerify title="RSVP" intro="First, verify your email. Your QR ticket is sent here, and you can use it to return and edit your RSVP." onVerified={setSession} />;
  }

  return (
    <form onSubmit={submit} className="card deco-frame space-y-6 !p-7 sm:!p-10">
      <div className="text-center">
        <p className="eyebrow">Reserve your seat</p>
        <h2 className="mt-4 text-2xl font-light uppercase tracking-[0.18em] text-ivory">Attendee details</h2>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal/40 bg-teal/10 px-4 py-3 text-sm">
        <span><span className="text-teal">✓ Verified</span> <span className="text-ivory">{session.email}</span></span>
        <button type="button" className="text-xs text-teal underline" onClick={async () => { await clearSession(); setSession(null); }}>Use a different email</button>
      </div>
      <div><label className="label" htmlFor="name">Full name</label>
        <input id="name" name="name" className="input" required minLength={2} maxLength={120} autoComplete="name" /></div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div><label className="label" htmlFor="position">Position</label>
          <input id="position" name="position" className="input" required minLength={2} maxLength={120} /></div>
        <div><label className="label" htmlFor="chapter">Chapter</label>
          <ChapterSelect key={chapters.length} id="chapter" chapters={chapters} onPick={(c) => { if (c) setRegion(c.region); }} /></div>
      </div>
      <div><label className="label" htmlFor="region">Region</label>
        <select id="region" className="input" value={region} onChange={(e) => setRegion(e.target.value)}>
          {REGIONS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
        </select>
        <p className="mt-1.5 text-xs text-muted">{isTravelling(region) ? 'After you RSVP, you can add your flights and accommodation.' : 'Davao Region: no travel details needed.'}</p></div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div><label className="label" htmlFor="mobile">Mobile number</label>
          <input id="mobile" name="mobile" type="tel" className="input" required maxLength={25} pattern="\+?[0-9][0-9 ()\-]{6,24}" placeholder="0917 123 4567" autoComplete="tel" /></div>
        <div><label className="label" htmlFor="messenger">Messenger link <span className="font-normal normal-case tracking-normal text-muted">(optional)</span></label>
          <input id="messenger" name="messenger" type="url" className="input" maxLength={300} placeholder="https://m.me/yourname" /></div>
      </div>
      {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}{error.includes('My RSVP') && <> <Link to="/my-rsvp" className="underline">Open My RSVP</Link></>}</p>}
      <button className="btn btn-primary w-full !py-3.5 !text-base" disabled={busy}>{busy ? 'Submitting…' : 'Submit RSVP'}</button>
      <p className="text-center text-xs text-muted">No payment needed. One RSVP per person; submitting reserves your slot pending approval.</p>
    </form>
  );
}
