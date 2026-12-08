-- Reset RSVP claims and related test data. Keeps admins, Event settings, chapters and invitations.
-- Run in Supabase > SQL Editor. THIS CANNOT BE UNDONE.

-- 1) Optional: preview rows that will be deleted and records that will be retained.
select
  (select count(*) from public.reservations)              as reservations_to_delete,
  (select count(*) from public.tickets)                   as tickets_to_delete,
  (select count(*) from public.travel_flight_passengers)  as flight_passengers_to_delete,
  (select count(*) from public.travel_stay_guests)        as stay_guests_to_delete,
  (select count(*) from public.travel_flights)            as flights_to_delete,
  (select count(*) from public.travel_stays)              as stays_to_delete,
  (select count(*) from public.reservation_history)       as history_to_delete,
  (select count(*) from public.email_codes)               as email_codes_to_delete,
  (select count(*) from public.email_sessions)            as email_sessions_to_delete,
  (select count(*) from public.invitations)               as invitations_retained,
  (select count(*) from public.chapters)                  as chapters_retained;

-- 2) Delete claims and their related data, atomically. Invitations and chapters are untouched.
-- This also clears flight/stay records and email-verification records.
begin;
truncate table
  public.tickets,
  public.travel_flight_passengers,
  public.travel_stay_guests,
  public.travel_flights,
  public.travel_stays,
  public.reservation_history,
  public.reservations,
  public.email_codes,
  public.email_sessions;

commit;
