import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash, randomInt } from 'node:crypto';
import { verificationEmail } from './_lib/email.js';
import { sendMail, serviceDb } from './_lib/server.js';

const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Public. Emails a 6-digit verification code (valid 10 minutes).
 * Rate limited per email (1 a minute, 5 an hour), per IP (20 an hour) and overall (200 an hour, protects the Gmail quota).
 * Always answers the same way whether or not the email has an RSVP, so it cannot be used to look people up.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (req.body?.website) return res.status(200).json({ ok: true });   // honeypot

  let db;
  try { db = serviceDb(); } catch (e) { return res.status(500).json({ error: (e as Error).message }); }

  const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '').split(',')[0].trim();
  const ipHash = ip ? sha256(`ip:${ip}`) : null;
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();

  const [{ count: lastMinute }, { count: lastHour }, ipCount, { count: allHour }] = await Promise.all([
    db.from('email_codes').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', since(60_000)),
    db.from('email_codes').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', since(3_600_000)),
    ipHash ? db.from('email_codes').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', since(3_600_000)) : Promise.resolve({ count: 0 }),
    db.from('email_codes').select('id', { count: 'exact', head: true }).gte('created_at', since(3_600_000)),
  ]);
  if ((allHour ?? 0) >= 200) return res.status(429).json({ error: 'We are sending a lot of codes right now. Please try again in a few minutes.' });
  if ((lastMinute ?? 0) > 0) return res.status(429).json({ error: 'A code was just sent. Please wait a minute before asking for another.' });
  if ((lastHour ?? 0) >= 5 || (ipCount.count ?? 0) >= 20) return res.status(429).json({ error: 'Too many codes requested. Please try again in an hour.' });

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const { error } = await db.from('email_codes').insert({
    email, code_hash: sha256(code), ip_hash: ipHash, expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  });
  if (error) return res.status(500).json({ error: 'Could not create a code. Please try again.' });

  try {
    await sendMail({ to: email, ...verificationEmail(code) });
  } catch (e) {
    return res.status(502).json({ error: `We could not send the email: ${String((e as Error).message ?? e).slice(0, 160)}` });
  }
  return res.status(200).json({ ok: true });
}
