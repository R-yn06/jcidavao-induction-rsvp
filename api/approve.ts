import type { VercelRequest, VercelResponse } from '@vercel/node';
import QRCode from 'qrcode';
import { esc, eventTable, eventWhen, isUuid, layout, requireAdmin, sendMail, serviceDb } from './_lib/server.js';

/**
 * Admin only. Approves a pending reservation (creating its QR ticket) and emails the ticket.
 * Also used to resend the email for an already approved reservation. Nothing is emailed for any other status.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  let db;
  try { db = serviceDb(); } catch (e) { return res.status(500).json({ error: (e as Error).message }); }
  const auth = await requireAdmin(req, db);
  if ('error' in auth) return res.status(auth.status).json({ error: auth.error });

  const id = req.body?.id;
  if (!isUuid(id)) return res.status(400).json({ error: 'Invalid reservation id.' });

  const { error: approveErr } = await db.rpc('approve_reservation', { p_id: id, p_admin: auth.userId });
  if (approveErr) {
    const msg = approveErr.message.includes('not_approvable') ? 'Declined or cancelled reservations must be reopened first.'
      : approveErr.message.includes('not_found') ? 'Reservation not found.' : approveErr.message;
    return res.status(400).json({ error: msg });
  }

  const { data: r } = await db.from('reservations').select('*, invitations(group_name)').eq('id', id).single();
  const { data: tickets } = await db.from('tickets').select('*').eq('reservation_id', id).eq('status', 'valid').order('ticket_no');
  const { data: ev } = await db.from('event_settings').select('title, venue, starts_at').single();
  if (!r || !tickets || !ev) return res.status(500).json({ error: 'Could not load reservation.' });

  try {
    const attachments = await Promise.all(tickets.map(async (t) => ({
      filename: `ticket-${r.reference}${tickets.length > 1 ? `-${t.ticket_no}` : ''}.png`,
      content: await QRCode.toBuffer(t.code, { margin: 2, width: 360, errorCorrectionLevel: 'M' }),
      cid: `ticket-${t.ticket_no}@jcidavao`,
    })));
    const blocks = tickets.map((t) => `
      <div style="border:1px solid #D9DFEC;border-radius:8px;padding:14px;margin:12px 0;text-align:center">
        <div style="font-weight:700">${esc(r.name)}</div>
        ${t.seat_label ? `<div style="color:#3A67B1">Seat ${esc(t.seat_label)}</div>` : ''}
        <img src="cid:ticket-${t.ticket_no}@jcidavao" alt="Your ticket QR code" width="220" height="220" style="margin-top:8px" />
      </div>`).join('');
    const group = (r.invitations as { group_name: string } | null)?.group_name;
    const html = layout('Your RSVP is confirmed', `
      <p style="line-height:1.55">Hi ${esc(r.name)}, your RSVP has been approved. Present the QR code below at the entrance. It admits one person and works once.</p>
      ${eventTable([['Event', ev.title], ['When', eventWhen(ev.starts_at)], ['Where', ev.venue ?? 'To be announced'],
        ...(group ? [['Invitation', group] as [string, string]] : []), ['Reference', r.reference]])}
      ${blocks}
      <p style="font-size:12px;color:#5D6884">Keep this code private. Anyone with it can use your ticket.</p>`);
    await sendMail({ to: r.email, subject: `Your QR ticket: ${ev.title} (${r.reference})`, html, attachments });
    await db.from('reservations').update({ email_sent_at: new Date().toISOString(), email_error: null }).eq('id', id);
    return res.status(200).json({ ok: true, emailSent: true });
  } catch (e) {
    const emailError = String((e as Error).message ?? e).slice(0, 300);
    await db.from('reservations').update({ email_error: emailError }).eq('id', id);
    return res.status(200).json({ ok: true, emailSent: false, emailError });
  }
}
