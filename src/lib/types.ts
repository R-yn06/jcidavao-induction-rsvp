import type { Category } from './categories';
export type Status = 'pending' | 'approved' | 'declined' | 'cancelled';

export interface PublicEvent {
  title: string; venue: string | null; starts_at: string | null; rsvp_open: boolean;
  show_public_count: boolean; seats_left: number; capacity: number | null; full: boolean;
}
export interface EventSettings {
  title: string; venue: string | null; starts_at: string | null; capacity: number;
  rsvp_open: boolean; show_public_count: boolean;
}
export interface Ticket {
  id: string; reservation_id: string; code: string; seat_label: string | null;
  status: 'valid' | 'revoked'; checked_in_at: string | null;
}
export interface Reservation {
  id: string; reference: string; name: string; email: string; local_org: string; position: string;
  status: Status; decline_reason: string | null; reviewed_at: string | null;
  email_sent_at: string | null; email_error: string | null; created_at: string;
  invitation_id: string | null; category: Category | null; mobile: string | null; messenger: string | null;
}
export interface Invitation {
  id: string; code: string; group_name: string; category: Category; contact_name: string | null;
  contact_email: string | null; slots: number; status: 'active' | 'revoked'; notes: string | null;
  emailed_at: string | null; created_at: string;
}
export interface PublicInvitation {
  group_name: string; category: Category; slots: number; claimed: number; status: 'active' | 'revoked';
  event: { title: string; venue: string | null; starts_at: string | null };
  claimants: { id: string; name: string; email: string; checked_in: boolean; last_edit: { by: string; at: string } | null }[];
  history: PublicHistoryEntry[];
}
type FromTo = { from: string | null; to: string | null };
export interface PublicHistoryEntry {
  action: 'claimed' | 'edited' | 'cancelled'; by: string; at: string; attendee: string | null;
  fields: string[]; name: FromTo | null; email: FromTo | null; reason: string | null;
}
export interface HistoryEntry {
  id: string; reservation_id: string; invitation_id: string | null; action: 'claimed' | 'edited' | 'cancelled';
  actor_name: string; attendee_name: string | null; changes: Record<string, Partial<FromTo>>; created_at: string;
}
export interface CheckinResult {
  result: 'admitted' | 'already_used' | 'revoked' | 'invalid';
  attendee: string | null; org: string | null; grp: string | null; seat_label: string | null;
  checked_in_at: string | null;
}
