/**
 * Branded email templates, matching the website: midnight background, topographic header with the JCI Davao,
 * Frontier 79 and OurMan marks, Montserrat headings (falls back to Helvetica/Arial where web fonts are blocked),
 * teal labels, ivory pill buttons and a white panel for the QR code.
 *
 * Built with tables and inline styles so it renders in Gmail, Outlook and Apple Mail.
 */
import { EMAIL_FOOTER_JPG, EMAIL_HEADER_JPG } from './brand-assets.js';

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const C = {
  night: '#08071C', card: '#100E30', panel: '#17133C', line: '#2C3262',
  ivory: '#F5F2EA', soft: '#C9C6D9', muted: '#A8AECC', teal: '#5BB9B5', cyan: '#0099D0', star: '#F2C500', midnight: '#17133C',
};
const SANS = "'Montserrat','Helvetica Neue',Helvetica,Arial,sans-serif";
const BODY = "'Inter','Helvetica Neue',Helvetica,Arial,sans-serif";
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";

export const HEADER_CID = 'header@jcidavao';
export const FOOTER_CID = 'footer@jcidavao';

/** Inline images every email uses (attached by sendMail). */
export const brandAttachments = () => [
  { filename: 'jci-davao.jpg', content: Buffer.from(EMAIL_HEADER_JPG, 'base64'), cid: HEADER_CID, contentType: 'image/jpeg' },
  { filename: 'jci-davao-footer.jpg', content: Buffer.from(EMAIL_FOOTER_JPG, 'base64'), cid: FOOTER_CID, contentType: 'image/jpeg' },
];

// ---------- Building blocks ----------
export const label = (t: string, color = C.teal) =>
  `<div style="font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:${color}">${esc(t)}</div>`;

export const para = (html: string, opts: { size?: number; color?: string; align?: 'left' | 'center' } = {}) =>
  `<p style="margin:0 0 16px;font-family:${BODY};font-size:${opts.size ?? 15}px;line-height:1.65;color:${opts.color ?? C.soft};text-align:${opts.align ?? 'left'}">${html}</p>`;

export const ornament = () => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:18px auto 22px"><tr>
    <td style="width:64px;border-top:1px solid ${C.teal};opacity:.6;font-size:0;line-height:0">&nbsp;</td>
    <td style="padding:0 12px;font-family:${SANS};font-size:14px;line-height:1;color:${C.star}">&#10022;</td>
    <td style="width:64px;border-top:1px solid ${C.teal};opacity:.6;font-size:0;line-height:0">&nbsp;</td>
  </tr></table>`;

/** Label / value rows between hairlines, like the event details on the site. */
export function facts(rows: [string, string][]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 22px;border-top:1px solid ${C.line}">
    ${rows.map(([k, v]) => `<tr>
      <td style="padding:12px 0;border-bottom:1px solid ${C.line};width:34%;vertical-align:top">${label(k)}</td>
      <td style="padding:12px 0;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ivory};letter-spacing:.5px">${esc(v)}</td>
    </tr>`).join('')}
  </table>`;
}

/** Ivory pill button (bulletproof: table cell, not CSS-only). */
export function button(href: string, text: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:8px auto 18px"><tr>
    <td bgcolor="${C.ivory}" style="border-radius:999px;background:${C.ivory}">
      <a href="${esc(href)}" style="display:inline-block;padding:14px 34px;font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:${C.midnight};text-decoration:none;border-radius:999px">${esc(text)}</a>
    </td></tr></table>`;
}

/** Bordered panel on the card (dark), or light for QR codes so scanners read them easily. */
export function panel(html: string, light = false) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px"><tr>
    <td style="padding:20px 22px;border-radius:14px;${light ? `background:#FFFFFF;border:1px solid #E6E3F0` : `background:${C.panel};border:1px solid ${C.line}`}">${html}</td>
  </tr></table>`;
}

const small = (html: string) => `<p style="margin:0 0 10px;font-family:${BODY};font-size:12px;line-height:1.6;color:${C.muted}">${html}</p>`;
export const link = (href: string, text: string) => `<a href="${esc(href)}" style="color:${C.teal};text-decoration:underline">${esc(text)}</a>`;

/** Full email: preheader, header art, eyebrow, serif lead, uppercase heading, ornament, content, footer. */
export function shell(o: { preheader: string; eyebrow: string; lead?: string; heading: string; content: string; footerNote?: string }) {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light">
<title>${esc(o.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;600;700&family=Inter:wght@400;500&family=Cormorant+Garamond:ital@1&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;background:${C.night}}
  a{color:${C.teal}}
  @media (max-width:620px){ .wrap{width:100% !important} .px{padding-left:22px !important;padding-right:22px !important} .h1{font-size:24px !important;letter-spacing:3px !important} }
</style>
</head>
<body style="margin:0;padding:0;background:${C.night}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.night}">${esc(o.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.night}" style="background:${C.night}">
  <tr><td align="center" style="padding:28px 12px">
    <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:${C.card};border:1px solid ${C.line};border-radius:18px" bgcolor="${C.card}">
      <tr><td style="padding:0;line-height:0;font-size:0">
        <img src="cid:${HEADER_CID}" width="600" alt="JCI Davao · Frontier 79 · OurMan" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:18px 18px 0 0">
      </td></tr>
      <tr><td class="px" align="center" style="padding:8px 44px 0;text-align:center">
        ${label(o.eyebrow)}
        ${o.lead ? `<div style="margin-top:16px;font-family:${SERIF};font-style:italic;font-size:20px;line-height:1.4;color:${C.soft}">${esc(o.lead)}</div>` : ''}
        <h1 class="h1" style="margin:12px 0 0;font-family:${SANS};font-size:28px;line-height:1.25;font-weight:300;letter-spacing:5px;text-transform:uppercase;color:${C.ivory}">${esc(o.heading)}</h1>
        ${ornament()}
      </td></tr>
      <tr><td class="px" style="padding:0 44px 8px">${o.content}</td></tr>
      <tr><td class="px" style="padding:8px 44px 0">
        ${o.footerNote ? small(o.footerNote) : ''}
        <div style="border-top:1px solid ${C.line};margin-top:8px;padding-top:16px;text-align:center">
          <div style="font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.ivory}">JCI Davao</div>
          <div style="margin-top:6px;font-family:${SERIF};font-style:italic;font-size:15px;color:${C.muted}">Induction and Senate Investiture Ceremony · MMXXVII</div>
        </div>
      </td></tr>
      <tr><td style="padding:14px 0 0;line-height:0;font-size:0">
        <img src="cid:${FOOTER_CID}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:0 0 18px 18px">
      </td></tr>
    </table>
    <div style="max-width:600px;margin:14px auto 0;font-family:${BODY};font-size:11px;line-height:1.6;color:#6E7396;text-align:center">
      You are receiving this because of an RSVP for the JCI Davao Induction and Senate Investiture Ceremony.
    </div>
  </td></tr>
</table>
</body></html>`;
}

// ---------- The three emails ----------

export function verificationEmail(code: string) {
  return {
    subject: `Your JCI Davao verification code: ${code}`,
    html: shell({
      preheader: `Your verification code is ${code}. It expires in 10 minutes.`,
      eyebrow: 'Verify your email', heading: 'Your code',
      content: `
        ${para('Use this code to continue with your RSVP for the JCI Davao Induction and Senate Investiture Ceremony.', { align: 'center' })}
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:8px auto 22px"><tr>
          <td style="padding:18px 30px;border:1px solid ${C.teal};border-radius:14px;background:${C.panel};font-family:${SANS};font-size:34px;font-weight:600;letter-spacing:12px;color:${C.ivory}">${esc(code)}</td>
        </tr></table>
        ${para('The code expires in <strong style="color:#F5F2EA">10 minutes</strong>. If you did not ask for it, you can ignore this email.', { size: 13, color: C.muted, align: 'center' })}`,
    }),
  };
}

export interface InviteEmailData {
  contactName: string | null; groupName: string; categoryLabel: string; slots: number; link: string;
  eventTitle: string; when: string; venue: string; travel: boolean;
}
export function invitationEmail(d: InviteEmailData) {
  return {
    subject: `Your invitation: ${d.eventTitle} (${d.groupName})`,
    html: shell({
      preheader: `${d.slots} slot${d.slots === 1 ? '' : 's'} reserved for ${d.groupName}. Share the link with your delegation.`,
      eyebrow: d.categoryLabel, lead: 'JCI Davao cordially invites you to the', heading: 'Induction and Senate Investiture',
      content: `
        ${para(`Dear ${esc(d.contactName || d.groupName)},`, { color: C.ivory })}
        ${para(`We have reserved <strong style="color:#F5F2EA">${d.slots} slot${d.slots === 1 ? '' : 's'}</strong> for <strong style="color:#F5F2EA">${esc(d.groupName)}</strong>. Please share the link below with the members attending. Each attendee opens it and fills in their own details, using one slot each.`)}
        ${facts([['Event', d.eventTitle], ['Date', d.when], ['Venue', d.venue], ['Slots', String(d.slots)]])}
        ${d.travel ? panel(`${label('Travelling to Davao')}<div style="height:8px"></div>${para('On the same link, your delegation can add flights and where you will stay, and update them any time. Our hospitality team uses these details to welcome you.', { size: 14 })}`) : ''}
        ${button(d.link, 'Open invitation')}
        ${para(`Or copy this link: <span style="word-break:break-all">${link(d.link, d.link)}</span>`, { size: 12, color: C.muted, align: 'center' })}`,
      footerNote: 'Share this link only with your delegation. Anyone with it can claim a slot. Every RSVP is reviewed by our team, and approved attendees receive their QR ticket by email.',
    }),
  };
}

export interface TicketEmailData {
  name: string; reference: string; eventTitle: string; when: string; venue: string; group: string | null;
  tickets: { cid: string; seat: string | null }[];
  travel: null | { lines: string[]; link: string };
  myRsvpUrl: string;
}
export function ticketEmail(d: TicketEmailData) {
  const qr = d.tickets.map((t) => panel(`
    <div style="text-align:center">
      <div style="font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:#204A91">Admit one</div>
      <div style="margin-top:6px;font-family:${SANS};font-size:18px;font-weight:600;color:#17133C">${esc(d.name)}</div>
      ${t.seat ? `<div style="margin-top:4px;font-family:${SANS};font-size:13px;color:#204A91">Seat ${esc(t.seat)}</div>` : ''}
      <img src="cid:${t.cid}" width="220" height="220" alt="Your ticket QR code" style="display:block;margin:14px auto 8px;border:0">
      <div style="font-family:${BODY};font-size:12px;color:#5D6884">Reference ${esc(d.reference)}</div>
    </div>`, true)).join('');
  const travel = d.travel ? panel(`
    ${label('Your travel details on file')}<div style="height:10px"></div>
    ${d.travel.lines.length
      ? d.travel.lines.map((l) => `<div style="font-family:${BODY};font-size:14px;line-height:1.6;color:${C.ivory}">${esc(l)}</div>`).join('')
      : para('No flights or accommodation yet. Please add them so our hospitality team can welcome you.', { size: 14 })}
    <div style="margin-top:10px;font-family:${BODY};font-size:13px">${link(d.travel.link, 'Add or update travel details')}</div>`) : '';
  return {
    subject: `Your QR ticket: ${d.eventTitle} (${d.reference})`,
    html: shell({
      preheader: `You're confirmed, ${d.name}. Your QR ticket is inside.`,
      eyebrow: 'Your RSVP is confirmed', lead: 'We look forward to welcoming you,', heading: d.name,
      content: `
        ${para('Your RSVP has been approved. Present the QR code below at the registration desk, on your phone or printed. It admits one person and can be used once.', { align: 'center' })}
        ${qr}
        ${facts([['Event', d.eventTitle], ['Date', d.when], ['Venue', d.venue], ...(d.group ? [['Invitation', d.group] as [string, string]] : [])])}
        ${travel}
        ${button(d.myRsvpUrl, 'View my RSVP')}
        ${para('Need to change something? Open My RSVP and verify this email to view or edit your details.', { size: 13, color: C.muted, align: 'center' })}`,
      footerNote: 'Keep this QR code private. Anyone with it can use your ticket.',
    }),
  };
}
