import type { VercelRequest, VercelResponse } from '@vercel/node';
import QRCode from 'qrcode';
import { ticketEmail } from './_lib/email.js';
import { appUrl, eventWhen, isUuid, requireAdmin, sendMail, serviceDb } from './_lib/server.js';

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

  const { data: r } = await db.from('reservations').select('*, invitations(group_name, region, code, is_public)').eq('id', id).single();
  const { data: tickets } = await db.from('tickets').select('*').eq('reservation_id', id).eq('status', 'valid').order('ticket_no');
  const { data: ev } = await db.from('event_settings').select('title, venue, starts_at').single();
  if (!r || !tickets || !ev) return res.status(500).json({ error: 'Could not load reservation.' });

  try {
    const attachments = await Promise.all(tickets.map(async (t) => ({
      filename: `ticket-${r.reference}${tickets.length > 1 ? `-${t.ticket_no}` : ''}.png`,
      content: await QRCode.toBuffer(t.code, { margin: 2, width: 360, errorCorrectionLevel: 'M' }),
      cid: `ticket-${t.ticket_no}@jcidavao`,
    })));
    const invRow = r.invitations as { group_name: string; region: string; code: string; is_public: boolean } | null;
    const group = invRow?.group_name;
    // Travel details on file for this guest (travelling chapters only).
    let travel: { lines: string[]; link: string } | null = null;
    if (invRow && invRow.region !== 'XI') {
      const [{ data: fl }, { data: st }] = await Promise.all([
        db.from('travel_flight_passengers').select('travel_flights(direction, airline, flight_no, airport, flight_date, flight_time)').eq('reservation_id', id),
        db.from('travel_stay_guests').select('travel_stays(name, address, check_in, check_out)').eq('reservation_id', id),
      ]);
      type F = { direction: string; airline: string | null; flight_no: string; airport: string | null; flight_date: string; flight_time: string | null };
      type S = { name: string; address: string; check_in: string | null; check_out: string | null };
      const flights = (fl ?? []).map((x) => x.travel_flights as unknown as F).filter(Boolean);
      const stays = (st ?? []).map((x) => x.travel_stays as unknown as S).filter(Boolean);
      const day = (d: string | null) => (d ? new Date(`${d}T00:00:00+08:00`).toLocaleDateString('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' }) : '');
      const lines = [
        ...flights.map((f) => `${f.direction === 'arrival' ? 'Arrival' : 'Departure'}: ${f.flight_no}${f.airline ? ` (${f.airline})` : ''}, ${day(f.flight_date)}${f.flight_time ? ` ${f.flight_time.slice(0, 5)}` : ''}${f.airport ? `, ${f.direction === 'arrival' ? 'from' : 'to'} ${f.airport}` : ''}`),
        ...stays.map((s) => `Staying at: ${s.name}, ${s.address}${s.check_in ? ` (${day(s.check_in)}${s.check_out ? ` to ${day(s.check_out)}` : ''})` : ''}`),
      ];
      travel = { lines, link: `${appUrl()}/invite?section=travel#invitation=${r.invitation_id}&code=${invRow.code}` };
    }
    const mail = ticketEmail({
      name: r.name, reference: r.reference, eventTitle: ev.title, when: eventWhen(ev.starts_at), venue: ev.venue ?? 'To be announced',
      group: invRow && !invRow.is_public ? group ?? null : null,
      tickets: tickets.map((t) => ({ cid: `ticket-${t.ticket_no}@jcidavao`, seat: t.seat_label })),
      travel, myRsvpUrl: `${appUrl()}/my-rsvp`,
    });
    await sendMail({ to: r.email, ...mail, attachments });
    await db.from('reservations').update({ email_sent_at: new Date().toISOString(), email_error: null }).eq('id', id);
    return res.status(200).json({ ok: true, emailSent: true });
  } catch (e) {
    const emailError = String((e as Error).message ?? e).slice(0, 300);
    await db.from('reservations').update({ email_error: emailError }).eq('id', id);
    return res.status(200).json({ ok: true, emailSent: false, emailError });
  }
}
