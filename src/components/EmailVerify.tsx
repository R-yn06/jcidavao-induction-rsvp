import { FormEvent, useEffect, useState } from 'react';
import { sendCode, verifyCode, type EmailSession } from '../lib/emailSession';

/** Two steps: send a 6-digit code to an email, then enter it. Calls onVerified with the new session. */
export default function EmailVerify({ title, intro, onVerified }: { title: string; intro: string; onVerified: (s: EmailSession) => void }) {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  async function send(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    const website = e ? String(new FormData(e.currentTarget).get('website') ?? '') : '';
    setBusy(true); setError('');
    try { await sendCode(email.trim(), website); setStep('code'); setWait(60); }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? '');
    setBusy(true); setError('');
    try { onVerified(await verifyCode(email.trim(), code)); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <div className="card deco-frame space-y-6 !p-7 sm:!p-10">
      <div className="text-center">
        <p className="eyebrow">Step {step === 'email' ? 1 : 2} of 2 · Verify your email</p>
        <h2 className="mt-4 text-2xl font-light uppercase tracking-[0.18em] text-ivory">{title}</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">{intro}</p>
      </div>
      {step === 'email' ? (
        <form onSubmit={send} className="space-y-5">
          <div><label className="label" htmlFor="v-email">Email</label>
            <input id="v-email" type="email" className="input" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></div>
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
          {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
          <button className="btn btn-primary w-full !py-3.5" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-5">
          <p className="text-center text-sm text-ivory/85">We sent a 6-digit code to <strong className="text-teal">{email}</strong>. Check your spam folder if you do not see it.</p>
          <div><label className="label" htmlFor="v-code">Verification code</label>
            <input id="v-code" name="code" className="input text-center font-display text-2xl tracking-[0.5em]" required inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}" maxLength={7} placeholder="••••••" autoFocus /></div>
          {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
          <button className="btn btn-primary w-full !py-3.5" disabled={busy}>{busy ? 'Checking…' : 'Verify'}</button>
          <div className="flex flex-wrap justify-between gap-3 text-xs">
            <button type="button" className="text-teal underline" onClick={() => { setStep('email'); setError(''); }}>Use a different email</button>
            <button type="button" className="text-teal underline disabled:no-underline disabled:opacity-50" disabled={wait > 0 || busy} onClick={() => send()}>
              {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
