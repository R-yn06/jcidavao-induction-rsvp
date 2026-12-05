import type { VercelRequest, VercelResponse } from '@vercel/node';
import { invitationEmail } from './_lib/email.js';
import { appUrl, CATEGORY_LABEL, eventWhen, isUuid, requireAdmin, sendMail, serviceDb } from './_lib/server.js';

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
  const mail = invitationEmail({
    contactName: inv.contact_name, groupName: inv.group_name, categoryLabel: CATEGORY_LABEL[inv.category] ?? 'Invitation',
    slots: inv.slots, link, eventTitle: ev.title, when: eventWhen(ev.starts_at), venue: ev.venue ?? 'To be announced',
    travel: Boolean(inv.region && inv.region !== 'XI'),
  });
  try {
    await sendMail({ to: inv.contact_email, ...mail });
  } catch (e) {
    return res.status(502).json({ error: `Email failed: ${String((e as Error).message ?? e).slice(0, 200)}` });
  }
  await db.from('invitations').update({ emailed_at: new Date().toISOString() }).eq('id', id);
  return res.status(200).json({ ok: true });
}
