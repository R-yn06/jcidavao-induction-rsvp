import { supabase } from './supabase';
import type { Chapter, Invitation, Reservation } from './types';

export interface AdminFlight {
  id: string; invitation_id: string; direction: 'arrival' | 'departure'; airline: string | null; flight_no: string | null;
  airport: string | null; flight_date: string | null; flight_time: string | null; notes: string | null; met_at: string | null;
  updated_by: string | null; updated_at: string;
}
export interface AdminStay {
  id: string; invitation_id: string; accommodation_type: 'hotel' | 'airbnb' | 'other'; name: string | null; address: string | null; map_url: string | null;
  check_in: string | null; check_out: string | null; notes: string | null; updated_by: string | null; updated_at: string;
}
export interface TravelData {
  chapters: Chapter[];
  invitations: Invitation[];
  /** Active claims (pending or approved) on invitations, plus public RSVPs. */
  people: Reservation[];
  flights: (AdminFlight & { people: Reservation[] })[];
  stays: (AdminStay & { people: Reservation[] })[];
}

/** Loads everything the Chapters and Travel pages need in one go. */
export async function loadTravelData(): Promise<TravelData> {
  const [ch, inv, res, fl, fp, st, sg] = await Promise.all([
    supabase.from('chapters').select('*').order('name'),
    supabase.from('invitations').select('*'),
    supabase.from('reservations').select('*').in('status', ['pending', 'approved']),
    supabase.from('travel_flights').select('*').order('flight_date').order('flight_time', { nullsFirst: false }),
    supabase.from('travel_flight_passengers').select('*'),
    supabase.from('travel_stays').select('*').order('check_in', { nullsFirst: false }),
    supabase.from('travel_stay_guests').select('*'),
  ]);
  const people = (res.data ?? []) as Reservation[];
  const byId = new Map(people.map((p) => [p.id, p]));
  const pick = (rows: { reservation_id: string }[]) => rows.map((r) => byId.get(r.reservation_id)).filter(Boolean) as Reservation[];
  const fpRows = (fp.data ?? []) as { flight_id: string; reservation_id: string }[];
  const sgRows = (sg.data ?? []) as { stay_id: string; reservation_id: string }[];
  return {
    chapters: (ch.data ?? []) as Chapter[],
    invitations: (inv.data ?? []) as Invitation[],
    people,
    flights: ((fl.data ?? []) as AdminFlight[]).map((f) => ({ ...f, people: pick(fpRows.filter((r) => r.flight_id === f.id)) })),
    stays: ((st.data ?? []) as AdminStay[]).map((s) => ({ ...s, people: pick(sgRows.filter((r) => r.stay_id === s.id)) })),
  };
}

/** The chapter a person counts toward: their own pick, else their invitation's default. */
export function chapterOf(p: Reservation, invitations: Map<string, Invitation>) {
  return p.chapter_id ?? (p.invitation_id ? invitations.get(p.invitation_id)?.chapter_id ?? null : null);
}
