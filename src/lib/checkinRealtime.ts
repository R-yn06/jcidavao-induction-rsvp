import type { CheckinResult } from './types';

export const CHECKIN_CHANNEL = 'admin-checkin-welcome';
export const CHECKIN_EVENT = 'guest-admitted';

export type CheckinWelcome = Pick<CheckinResult, 'attendee' | 'attendee_position' | 'org' | 'grp'>;

export function readCheckinWelcome(payload: unknown): CheckinWelcome | null {
  if (!payload || typeof payload !== 'object') return null;
  const value = payload as Record<string, unknown>;
  const keys: (keyof CheckinWelcome)[] = ['attendee', 'attendee_position', 'org', 'grp'];
  if (keys.some((key) => value[key] !== null && typeof value[key] !== 'string')) return null;
  return {
    attendee: value.attendee as string | null,
    attendee_position: value.attendee_position as string | null,
    org: value.org as string | null,
    grp: value.grp as string | null,
  };
}
