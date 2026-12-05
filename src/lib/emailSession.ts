import { supabase } from './supabase';

/**
 * A verified-email session for the public RSVP and "My RSVP" pages.
 * The token is random, stored only on this device, and the database keeps just its hash. It expires after 30 days.
 */
export interface EmailSession { token: string; email: string }
const KEY = 'jci-rsvp-session';

export function getSession(): EmailSession | null {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return s?.token && s?.email ? s : null; } catch { return null; }
}
export function saveSession(s: EmailSession) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }
export async function clearSession() {
  const s = getSession();
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  if (s) await supabase.rpc('end_email_session', { p_token: s.token });
}

export async function sendCode(email: string, website = '') {
  const res = await fetch('/api/email-code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, website }) });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(json.error ?? 'We could not send the code. Please try again.');
}

const CODE_ERRORS: Record<string, string> = {
  invalid_code: 'That code is not right. Please check the email and try again.',
  too_many_attempts: 'Too many wrong tries. Please ask for a new code.',
  code_expired: 'That code has expired. Please ask for a new code.',
  no_code: 'Please ask for a code first.',
};

export async function verifyCode(email: string, code: string): Promise<EmailSession> {
  const { data, error } = await supabase.rpc('verify_email_code', { p_email: email, p_code: code });
  if (error) throw new Error(Object.entries(CODE_ERRORS).find(([k]) => error.message.includes(k))?.[1] ?? 'Could not verify the code. Please try again.');
  const r = data as { token?: string; email?: string; error?: string; attempts_left?: number };
  if (r.error) {
    const left = r.error === 'invalid_code' && r.attempts_left ? ` ${r.attempts_left} tr${r.attempts_left === 1 ? 'y' : 'ies'} left.` : '';
    throw new Error((CODE_ERRORS[r.error] ?? 'Could not verify the code.') + left);
  }
  const s = { token: r.token!, email: r.email! };
  saveSession(s);
  return s;
}
