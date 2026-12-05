-- One seat per RSVP: every attendee submits their own RSVP.
drop function if exists public.submit_rsvp(text, text, text, text, int);
drop function if exists public.get_public_event();

alter table public.event_settings drop column max_seats_per_rsvp;

-- Any RSVP created before this change keeps its seat count; new ones are always 1.
alter table public.reservations alter column seats set default 1;
alter table public.reservations add constraint reservations_one_seat check (seats = 1) not valid;

create function public.get_public_event() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', e.title, 'venue', e.venue, 'starts_at', e.starts_at,
    'rsvp_open', e.rsvp_open,
    'show_public_count', e.show_public_count,
    'seats_left', greatest(e.capacity - r.reserved, 0),
    'capacity', case when e.show_public_count then e.capacity end,
    'full', (e.capacity - r.reserved) <= 0)
  from event_settings e
  cross join lateral (select coalesce(sum(seats),0)::int as reserved from reservations where status in ('pending','approved')) r;
$$;
grant execute on function public.get_public_event() to anon, authenticated;

create function public.submit_rsvp(p_name text, p_email text, p_org text, p_position text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e event_settings;
  reserved int;
  ref text;
  tries int := 0;
begin
  p_name := btrim(coalesce(p_name,'')); p_email := lower(btrim(coalesce(p_email,'')));
  p_org := btrim(coalesce(p_org,'')); p_position := btrim(coalesce(p_position,''));
  if char_length(p_name) < 2 or char_length(p_name) > 120 then raise exception 'invalid_name'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email'; end if;
  if char_length(p_org) < 2 or char_length(p_org) > 160 then raise exception 'invalid_org'; end if;
  if char_length(p_position) < 2 or char_length(p_position) > 120 then raise exception 'invalid_position'; end if;

  select * into e from event_settings for update;          -- serializes concurrent RSVPs
  if not e.rsvp_open then raise exception 'rsvp_closed'; end if;
  select coalesce(sum(seats),0) into reserved from reservations where status in ('pending','approved');
  if reserved + 1 > e.capacity then raise exception 'full'; end if;

  loop
    ref := 'IND-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
    begin
      insert into reservations (reference, name, email, local_org, position, seats)
      values (ref, p_name, p_email, p_org, p_position, 1);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref);
end $$;
grant execute on function public.submit_rsvp(text, text, text, text) to anon, authenticated;
