-- Newer Supabase projects do not grant table access to the API roles by default.
-- Grant exactly what the app needs. Row Level Security still limits authenticated users to admins.

-- Signed-in admins (browser): read through RLS policies; column-limited updates were granted in 0001.
grant select on public.admins, public.event_settings, public.reservations, public.tickets, public.invitations
  to authenticated;

-- Server functions in /api use the service role key.
grant select, insert, update, delete on public.admins, public.event_settings, public.reservations,
  public.tickets, public.invitations to service_role;

-- Anonymous visitors get no table access; they only call the RSVP / invitation functions.
revoke all on public.admins, public.event_settings, public.reservations, public.tickets, public.invitations from anon;
