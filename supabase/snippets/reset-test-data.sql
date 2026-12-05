-- Reset all RSVP test data. Keeps admins, admin logins and Event settings (title, date, venue, capacity).
-- Run in Supabase > SQL Editor. THIS CANNOT BE UNDONE.

-- 1) Optional: see what will be deleted.
select
  (select count(*) from public.reservations)        as reservations,
  (select count(*) from public.tickets)             as tickets,
  (select count(*) from public.invitations)         as invitations,
  (select count(*) from public.chapters)            as chapters,
  (select count(*) from public.travel_flights)      as flights,
  (select count(*) from public.travel_stays)        as stays,
  (select count(*) from public.reservation_history) as history,
  (select count(*) from public.email_codes)         as email_codes,
  (select count(*) from public.email_sessions)      as email_sessions;

-- 2) Delete everything (all or nothing).
begin;
truncate table
  public.tickets,
  public.travel_flight_passengers,
  public.travel_stay_guests,
  public.travel_flights,
  public.travel_stays,
  public.reservation_history,
  public.reservations,
  public.invitations,
  public.chapters,
  public.email_codes,
  public.email_sessions;

-- Start the Chapters tracker with JCI Davao again (delete this line for a completely empty tracker).
insert into public.chapters (name, region, city) values ('JCI Davao', 'XI', 'Davao City');
commit;
