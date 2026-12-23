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
  chapter_id: string | null;
}
export interface Invitation {
  id: string; code: string; short_code: string; invitation_type: 'chapter' | 'individual';
  group_name: string; position: string | null; category: Category; contact_name: string | null;
  contact_email: string | null; slots: number; status: 'active' | 'revoked'; notes: string | null;
  emailed_at: string | null; created_at: string; chapter_id: string | null; region: string; is_public: boolean;
}
export interface Chapter { id: string; name: string; region: string; city: string | null; notes: string | null; created_at: string }
export interface PublicChapter { id: string; name: string; region: string }
export interface PublicClaimant {
  id: string; name: string; email: string; position: string; chapter: string; chapter_id: string | null;
  checked_in: boolean; last_edit: { by: string; at: string } | null;
}
export interface PublicFlight {
  id: string; direction: 'arrival' | 'departure'; airline: string | null; flight_no: string | null; airport: string | null;
  date: string | null; time: string | null; notes: string | null; updated_by: string | null; updated_at: string; people: string[];
}
export interface PublicStay {
  id: string; accommodation_type: 'hotel' | 'airbnb' | 'other'; name: string | null; address: string | null;
  map_url: string | null; check_in: string | null; check_out: string | null;
  notes: string | null; updated_by: string | null; updated_at: string; people: string[];
}
export interface PublicInvitation {
  group_name: string; position?: string | null; category: Category; slots: number; claimed: number; status: 'active' | 'revoked';
  invitation_type: 'chapter' | 'individual';
  event: { title: string; venue: string | null; starts_at: string | null };
  region: string; travel: boolean; is_public?: boolean; chapter_id: string | null; chapter_name: string | null; chapters: PublicChapter[];
  claimants: PublicClaimant[]; flights: PublicFlight[]; stays: PublicStay[];
  history: PublicHistoryEntry[];
}
type FromTo = { from: string | null; to: string | null };
export type HistoryAction = 'claimed' | 'edited' | 'cancelled' | 'flight_added' | 'flight_edited' | 'flight_removed' | 'stay_added' | 'stay_edited' | 'stay_removed';
export interface PublicHistoryEntry {
  action: HistoryAction; by: string; at: string; attendee: string | null;
  fields: string[]; name: FromTo | null; email: FromTo | null; reason: string | null;
  details?: Record<string, Partial<FromTo>> | null;
}
export interface HistoryEntry {
  id: string; reservation_id: string | null; invitation_id: string | null; action: HistoryAction;
  actor_name: string; attendee_name: string | null; changes: Record<string, Partial<FromTo>>; created_at: string;
  via?: 'link' | 'admin'; admin_email?: string | null;
}
export interface CheckinResult {
  result: 'admitted' | 'already_used' | 'revoked' | 'invalid';
  attendee: string | null; attendee_position: string | null; org: string | null; grp: string | null; seat_label: string | null;
  checked_in_at: string | null;
}
export interface MyRsvp {
  reference: string; name: string; position: string; chapter: string; status: Status; created_at: string;
  is_public: boolean; group_name: string | null; region: string | null; travel: boolean;
  short_code: string | null; checked_in: boolean;
}
