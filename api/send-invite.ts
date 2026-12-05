import type { VercelRequest, VercelResponse } from '@vercel/node';
import { appUrl, CATEGORY_LABEL, esc, eventTable, eventWhen, isUuid, layout, requireAdmin, sendMail, serviceDb } from './_lib/server.js';

/** Admin only. Emails an active invitation link to the invitation's contact person. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  let db;
  try { db = serviceDb(); } catch (e) { return res.status(500).json({ error: (e as Error).message }); }
  const auth = await requireAdmin(req, db);
  if ('error' in auth) return res.status(auth.status).json({ error: auth.error });

  const id = req.body?.id;
  if (!isUuid(id)) return res.status(400).json({ error: 'Invalid invitation id.' });
  const { data: inv } = await db.from('invitations').select('*').eq('id', id).maybeSingle();
  if (!inv) return res.status(404).json({ error: 'Invitation not found.' });
  if (inv.status !== 'active') return res.status(400).json({ error: 'This invitation is revoked. Reactivate it first.' });
  if (!inv.contact_email) return res.status(400).json({ error: 'Add a contact email first.' });
  const { data: ev } = await db.from('event_settings').select('title, venue, starts_at').single();
  if (!ev) return res.status(500).json({ error: 'Event not configured.' });

  const link = `${appUrl()}/invite#invitation=${inv.id}&code=${inv.code}`;
  const html = layout(`You're invited: ${ev.title}`, `
    <p style="line-height:1.55">Hi${inv.contact_name ? ` ${esc(inv.contact_name)}` : ''}, JCI Davao has reserved
      <strong>${inv.slots} slot${inv.slots > 1 ? 's' : ''}</strong> for <strong>${esc(inv.group_name)}</strong>
      (${esc(CATEGORY_LABEL[inv.category] ?? inv.category)}).</p>
    <p style="line-height:1.55">Share the link below with the people attending. Each attendee opens it and fills in their own details,
      using one slot each. Everyone who opens the link can see who has already claimed a slot (name and email).
      Each RSVP is reviewed by our team, and approved attendees receive their QR ticket by email.</p>
    ${eventTable([['Event', ev.title], ['When', eventWhen(ev.starts_at)], ['Where', ev.venue ?? 'To be announced'], ['Slots', String(inv.slots)]])}
    <p><a href="${esc(link)}" style="background:#F58823;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none;font-weight:700;display:inline-block">Open invitation</a></p>
    <p style="font-size:12px;color:#5D6884;word-break:break-all">Or copy this link: ${esc(link)}</p>
    <p style="font-size:12px;color:#5D6884">Share it only with your delegation. Anyone with the link can claim a slot.</p>`);
  try {
    await sendMail({ to: inv.contact_email, subject: `Your invitation: ${ev.title} (${inv.group_name})`, html });
  } catch (e) {
    return res.status(502).json({ error: `Email failed: ${String((e as Error).message ?? e).slice(0, 200)}` });
  }
  await db.from('invitations').update({ emailed_at: new Date().toISOString() }).eq('id', id);
  return res.status(200).json({ ok: true });
}
