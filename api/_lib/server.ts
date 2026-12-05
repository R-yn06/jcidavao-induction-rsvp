import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import WebSocket from 'ws';

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Server is missing ${name}`);
  return v;
}

export const appUrl = () => (process.env.APP_URL ?? 'https://induction79.jcidavao.org').replace(/\/$/, '');

export const serviceDb = () =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
    // Node 20 has no global WebSocket; supabase-js needs one at construction time.
    realtime: { transport: WebSocket as never },
  });

/** Returns the admin's user id, or an HTTP error to send back. */
export async function requireAdmin(req: VercelRequest, db: SupabaseClient): Promise<{ userId: string } | { status: number; error: string }> {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return { status: 401, error: 'Please sign in again.' };
  const { data } = await db.auth.getUser(token);
  if (!data.user) return { status: 401, error: 'Please sign in again.' };
  const { data: row } = await db.from('admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
  if (!row) return { status: 403, error: 'Not an admin.' };
  return { userId: data.user.id };
}

export function eventWhen(startsAt: string | null) {
  return startsAt
    ? new Date(startsAt).toLocaleString('en-PH', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Manila' })
    : 'To be announced';
}

/** Branded email shell matching the site (navy header, orange button). */
export function layout(heading: string, inner: string) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111936">
    <div style="background:#0A0F29;color:#fff;padding:18px 22px;border-radius:8px 8px 0 0">
      <div style="font-size:13px;opacity:.8">JCI Davao</div>
      <div style="font-size:20px;font-weight:700;margin-top:4px">${esc(heading)}</div></div>
    <div style="border:1px solid #D9DFEC;border-top:0;padding:22px;border-radius:0 0 8px 8px">${inner}</div></div>`;
}

export function eventTable(rows: [string, string][]) {
  return `<table style="font-size:14px;margin:12px 0">${rows
    .map(([k, v]) => `<tr><td style="color:#5D6884;padding-right:14px">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`;
}

export async function sendMail(opts: { to: string; subject: string; html: string; attachments?: nodemailer.SendMailOptions['attachments'] }) {
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'smtp.gmail.com', port, secure: port === 465,
    auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
  });
  await transport.sendMail({ from: process.env.EMAIL_FROM ?? env('SMTP_USER'), ...opts });
}

export const CATEGORY_LABEL: Record<string, string> = {
  national_board: 'National Board / Officers', partners: 'Partners', sister_chapter: 'Sister Chapter',
  visiting_chapter: 'Visiting Chapters', others: 'Others',
};
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
