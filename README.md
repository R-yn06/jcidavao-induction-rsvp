# JCI Davao Induction and Senate Investiture 2027: RSVP

Vite + React + Tailwind site on Vercel, with Supabase (Postgres + Auth) and Gmail SMTP.
Same branding as `jcidavao-doomsday-tickets`. Target domain: `induction79.jcidavao.org`.

## How it works

1. An attendee fills in name, email, Local Organization and Position on `/`. Each RSVP is one seat, so every attendee submits their own. No account, no payment. Pending and approved RSVPs count against the 250 capacity.
2. An admin signs in at `/admin`, opens **Reservations** and approves or declines.
3. **Only on approval** the server creates the QR ticket and emails it (Gmail SMTP). Declining or cancelling sends no email.
4. Admins can view the QR ticket, assign an optional seat label, and resend the email.
5. On the day, **Check-in** (`/admin/checkin`) takes input from the QR scanner device. It acts like a keyboard, so the box stays focused and each scan is submitted automatically. Results are ADMIT, ALREADY CHECKED IN, REVOKED or INVALID.
6. Successful admissions update the separate welcome display. Guest details travel only over a private Realtime channel authorized for signed-in admins.

The dashboard shows reserved, left, pending, approved and checked-in counts. You can change capacity, close RSVPs, and toggle whether "seats left" is shown publicly.

## Setup

### 1. Supabase
1. Create a project. In the SQL editor run the files in `supabase/migrations/` in order (`0001` to `0015`), or push them with `supabase db push --db-url "$DB_URL"`. Migration `0015` authorizes only admins to publish or receive check-in welcome broadcasts.
2. Authentication > Users > **Add user** (email + password, tick auto-confirm). Copy the user's UUID.
3. Make them an admin:
   ```sql
   insert into public.admins (user_id) values ('<user uuid>');
   ```
4. In Authentication > Sign In / Providers, disable **Allow new users to sign up** so only users you create can sign in.

### 2. Gmail SMTP
Use a JCI Davao Gmail account with 2-step verification on, then create an **App password** (Google Account > Security > App passwords). Gmail limits sending to about 500 emails a day, which is enough for 250 seats.

### 3. Environment variables
Copy `.env.example` to `.env` locally, and set the same names in Vercel > Project > Settings > Environment Variables.
`SUPABASE_SERVICE_ROLE_KEY` and `SMTP_PASS` are server only. Never prefix them with `VITE_`.

### 4. Deploy
Import the repo in Vercel (framework preset: Vite). Add the domain `induction79.jcidavao.org` under Settings > Domains and create the DNS record Vercel shows (CNAME `induction79` to `cname.vercel-dns.com`).

### Local development
```
npm install
npm run dev        # serves the site and the /api email functions, using .env.local
```

## Site mode: RSVP only or full website
Set `VITE_SITE_MODE` (in `.env.local` and in Vercel > Settings > Environment Variables):
- `rsvp` (default): only the RSVP page, Contact Us page, invitation links and `/admin` are public. Other pages redirect to `/`.
- `full`: the full event website: Home, The Event, Program, Board 2027, The Quill, and RSVP at `/rsvp`.

Vite reads this at build time, so redeploy after changing it on Vercel. To preview the full site before launch, set `full` for the **Preview** environment only and `rsvp` for **Production**.

Website copy (program, board names and photos, The Quill articles, FAQs, dress code, contact links) is in `src/content/site.ts`. Date, time, venue and seat counts come from Admin > Dashboard > Event settings. Board photos go in `public/board/`.

## Invitation links
- Admin creates a chapter invitation per Local Organization / group with a category and slot count, or a one-slot Individual / Special invitation for a named invitee. Individual invitations have no chapter association and are not added to the Chapters tracker.
- Invitation links use a unique `/i/<code>` URL. Existing `/invite#invitation=...&code=...` links remain supported.
- Each attendee claims one slot with their name, position, mobile, email and optional Messenger link. Chapter invitations also collect a chapter unless the invitation locks one; individual invitees are not assigned a chapter.
- Travelling invitees can add optional flight and accommodation details in the same claim form. Partial, unfinalized details are saved with the claim and can be completed later.
- Anyone with the link sees who claimed (name and email only), and can **edit** or **cancel** any slot. They must give their name, which is logged in the history ("Edited by: ...").
- Changing a slot's name or email counts as a new person: the old QR ticket stops working and the claim returns to pending for approval. Checked-in slots cannot be changed.

## Public RSVP and My RSVP
- The public RSVP asks for a **6-digit email code** first (sent by `/api/email-code` through Gmail; 10-minute expiry, 5 tries, rate limited per email and IP). Then it asks the same details as invitation links: name, position, chapter, region, mobile, Messenger.
- Each public RSVP gets a private one-person page with the same edit, cancel, travel and history tools as invitation links.
- **My RSVP** (`/my-rsvp`): anyone verifies their email and sees every RSVP made with it (public or invitation), with a button to open and edit it. Sessions last 30 days on that device; only a hash of the session token is stored.
- On approval, a chapter that is not yet in the tracker is added (with the RSVP's region) and linked.

## Chapters and travel
- **Admin > Chapters** is the chapters tracker. Add chapters one at a time or paste a list, each with its region. It shows invitations, attendees and travel progress per chapter, grouped by region.
- When creating an invitation, type or pick the **JCI Chapter**. Existing chapters are suggested; a new name is added to the tracker automatically. Names are tidied and de-duplicated ("cebu", "JCI  Cebu" and "JCI Cebu" are one chapter). Changing the region or renaming a chapter updates everything linked to it.
- Each invitation has a **chapter** and a **region**. When a chapter is set, it is locked on the claim link: attendees cannot change it, and the database enforces this. Invitations without a chapter (e.g. National Board) let attendees pick from the tracked chapters, or choose "Other" to type one.
- Invitations outside Davao Region (Region XI) also show **Travel & stay** on the same link: arrival flights, departure flights and accommodation, including accommodation type. One entry can cover several attendees; add more if the group is split. Guests and admins edit the same records, and every change is logged.
- **Admin > Travel** is the hospitality board: arrivals and departures by day (with a live tracking link and a "welcomed" checkbox), accommodation, and attendees still missing details, with a button to copy their invitation link.
- Airport, airline/airport suggestions and the hospitality contact line are in `TRAVEL` in `src/content/site.ts`.

## Security notes
- **Database:** every table has Row Level Security. Signed-out visitors have no table access and can only call the public functions (each needs an invitation link's secret code or a verified-email session). Admin functions check the `admins` table and are refused to signed-out visitors. Run `supabase/snippets/security-audit.sql` to verify on the live database.
- **Secrets:** the service role key and Gmail password are only used by the Vercel functions in `/api` and never reach the browser. Only `VITE_` variables are public.
- **Admin access:** in Supabase > Authentication > Sign In / Providers, turn **off** "Allow new users to sign up", so only accounts you create can sign in. Consider enabling MFA for admin accounts.
- **Admin travel edits** appear to guests as "JCI Davao"; the admin's email is kept for the admin history only.
- **Browser protection:** `vercel.json` sends a strict Content Security Policy (only this site's scripts; data only to Supabase), clickjacking protection, HSTS, a referrer policy and a permissions policy (camera for this site only).
- **Email:** verification codes expire in 10 minutes, lock after 5 wrong tries, and are rate limited per email, per IP and overall. Responses do not reveal whether an email has an RSVP.
- **Links:** the legacy invitation secret and email-session tokens are 256-bit random values. New links use unique 80-bit random alphanumeric short codes; the legacy secret remains in use for the existing invitation RPC authorization and is not included in the shareable URL. Previously issued long links continue to work.

## Placeholders to fill in
Event date, time and venue are not set. Edit them in **Dashboard > Event settings**.
