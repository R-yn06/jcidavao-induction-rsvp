import type { CheckinResult } from './types';

export const CHECKIN_CHANNEL = 'admin-checkin-welcome';
export const CHECKIN_EVENT = 'guest-admitted';
const LOCAL_CHECKIN_EVENT = 'jci-local-checkin-welcome';
let localPublisher: BroadcastChannel | null = null;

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

export function publishLocalCheckinWelcome(welcome: CheckinWelcome): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      localPublisher ??= new BroadcastChannel(LOCAL_CHECKIN_EVENT);
      localPublisher.postMessage(welcome);
    } else {
      window.dispatchEvent(new CustomEvent(LOCAL_CHECKIN_EVENT, { detail: welcome }));
    }
  } catch {
    // The local check-in result remains available if this browser blocks BroadcastChannel.
  }
}

export function listenForLocalCheckinWelcome(callback: (welcome: CheckinWelcome) => void): () => void {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(LOCAL_CHECKIN_EVENT);
    channel.onmessage = ({ data }) => {
      const welcome = readCheckinWelcome(data);
      if (welcome) callback(welcome);
    };
    return () => channel.close();
  }
  const listener = (event: Event) => {
    const welcome = readCheckinWelcome((event as CustomEvent).detail);
    if (welcome) callback(welcome);
  };
  window.addEventListener(LOCAL_CHECKIN_EVENT, listener);
  return () => window.removeEventListener(LOCAL_CHECKIN_EVENT, listener);
}
