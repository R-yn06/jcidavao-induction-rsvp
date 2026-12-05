/**
 * Site mode, set at build time with VITE_SITE_MODE:
 *   rsvp  (default) Only the RSVP page, invitation links and /admin are reachable.
 *                   Use while the full event details are still being finalized.
 *   full            The full event website: Home, Event, Program, The Quill, Board, RSVP.
 * Changing it on Vercel needs a redeploy, because Vite bakes env vars into the build.
 */
export type SiteMode = 'rsvp' | 'full';
export const SITE_MODE: SiteMode = String(import.meta.env.VITE_SITE_MODE ?? '').trim().toLowerCase() === 'full' ? 'full' : 'rsvp';
export const FULL_SITE = SITE_MODE === 'full';
/** Where the RSVP form lives in each mode. */
export const RSVP_PATH = FULL_SITE ? '/rsvp' : '/';
