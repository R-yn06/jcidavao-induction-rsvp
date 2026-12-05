-- Admins can add, edit and remove flights and accommodation for any invitation or public RSVP.
-- Link holders and admins go through the same internal functions, so validation is identical.
-- History records who made each change: link edits keep the name typed on the link; admin edits are shown publicly as
-- "JCI Davao" and keep the admin's email for the admin view only.

alter table public.reservation_history
  add column via text not null default 'link' check (via in ('link', 'admin')),
  add column admin_email text;

-- ---------- Internal (not callable by anon / authenticated) ----------
create function public.travel_save_flight(
  p_inv uuid, p_flight uuid, p_editor text, p_via text, p_admin_email text,
  p_direction text, p_airline text, p_flight_no text, p_airport text, p_date date, p_time time, p_notes text, p_passengers uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare fid uuid; before jsonb; after jsonb;
begin
  if p_direction is null or p_direction not in ('arrival','departure') then raise exception 'invalid_direction'; end if;
  p_flight_no := upper(regexp_replace(btrim(coalesce(p_flight_no,'')), '\s+', ' ', 'g'));
  if p_flight_no !~ '^[A-Z0-9]{2,3} ?[0-9]{1,4}[A-Z]?$' then raise exception 'invalid_flight_no'; end if;
  p_airline := nullif(btrim(coalesce(p_airline,'')),'');
  p_airport := nullif(btrim(coalesce(p_airport,'')),'');
  p_notes := nullif(btrim(coalesce(p_notes,'')),'');
  if char_length(p_airline) > 80 then raise exception 'invalid_airline'; end if;
  if char_length(p_airport) > 80 then raise exception 'invalid_airport'; end if;
  if char_length(p_notes) > 300 then raise exception 'invalid_notes'; end if;
  if p_date is null or p_date < current_date - 30 or p_date > current_date + 730 then raise exception 'invalid_date'; end if;
  perform public.check_invite_people(p_inv, p_passengers, 'invalid_passengers');

  if p_flight is null then
    insert into travel_flights (invitation_id, direction, airline, flight_no, airport, flight_date, flight_time, notes, updated_by)
    values (p_inv, p_direction, p_airline, p_flight_no, p_airport, p_date, p_time, p_notes, p_editor)
    returning id into fid;
  else
    select id into fid from travel_flights where id = p_flight and invitation_id = p_inv for update;
    if fid is null then raise exception 'flight_not_found'; end if;
    before := public.flight_snapshot(fid);
    update travel_flights set direction = p_direction, airline = p_airline, flight_no = p_flight_no, airport = p_airport,
      flight_date = p_date, flight_time = p_time, notes = p_notes, updated_by = p_editor, updated_at = now()
    where id = fid;
    delete from travel_flight_passengers where flight_id = fid;
  end if;
  insert into travel_flight_passengers (flight_id, reservation_id) select distinct fid, x from unnest(p_passengers) x;
  after := public.flight_snapshot(fid);
  if before is not null and before = after then return fid; end if;

  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes, via, admin_email)
  values (p_inv, case when before is null then 'flight_added' else 'flight_edited' end, p_editor,
          initcap(p_direction) || ' · ' || p_flight_no,
          case when before is null then public.jsonb_added(after) else public.jsonb_diff(before, after) end, p_via, p_admin_email);
  return fid;
end $$;

create function public.travel_delete_flight(p_inv uuid, p_flight uuid, p_editor text, p_via text, p_admin_email text) returns void
language plpgsql security definer set search_path = public as $$
declare f travel_flights; snap jsonb;
begin
  select * into f from travel_flights where id = p_flight and invitation_id = p_inv for update;
  if not found then raise exception 'flight_not_found'; end if;
  snap := public.flight_snapshot(f.id);
  delete from travel_flights where id = f.id;
  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes, via, admin_email)
  values (p_inv, 'flight_removed', p_editor, initcap(f.direction) || ' · ' || f.flight_no,
          (select coalesce(jsonb_object_agg(k, jsonb_build_object('from', v)), '{}'::jsonb) from jsonb_each(snap) e(k, v) where v <> 'null'::jsonb),
          p_via, p_admin_email);
end $$;

create function public.travel_save_stay(
  p_inv uuid, p_stay uuid, p_editor text, p_via text, p_admin_email text,
  p_name text, p_address text, p_map_url text, p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; before jsonb; after jsonb;
begin
  p_name := btrim(coalesce(p_name,'')); p_address := btrim(coalesce(p_address,''));
  p_map_url := nullif(btrim(coalesce(p_map_url,'')),''); p_notes := nullif(btrim(coalesce(p_notes,'')),'');
  if char_length(p_name) not between 2 and 160 then raise exception 'invalid_stay_name'; end if;
  if char_length(p_address) not between 3 and 300 then raise exception 'invalid_address'; end if;
  if p_map_url is not null and (p_map_url !~* '^https?://\S+$' or char_length(p_map_url) > 500) then raise exception 'invalid_map_url'; end if;
  if char_length(p_notes) > 300 then raise exception 'invalid_notes'; end if;
  if (p_check_in is not null and (p_check_in < current_date - 30 or p_check_in > current_date + 730))
     or (p_check_out is not null and (p_check_out < current_date - 30 or p_check_out > current_date + 730)) then
    raise exception 'invalid_date';
  end if;
  if p_check_in is not null and p_check_out is not null and p_check_out < p_check_in then raise exception 'invalid_stay_dates'; end if;
  perform public.check_invite_people(p_inv, p_guests, 'invalid_guests');

  if p_stay is null then
    insert into travel_stays (invitation_id, name, address, map_url, check_in, check_out, notes, updated_by)
    values (p_inv, p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_editor)
    returning id into sid;
  else
    select id into sid from travel_stays where id = p_stay and invitation_id = p_inv for update;
    if sid is null then raise exception 'stay_not_found'; end if;
    before := public.stay_snapshot(sid);
    update travel_stays set name = p_name, address = p_address, map_url = p_map_url, check_in = p_check_in,
      check_out = p_check_out, notes = p_notes, updated_by = p_editor, updated_at = now()
    where id = sid;
    delete from travel_stay_guests where stay_id = sid;
  end if;
  insert into travel_stay_guests (stay_id, reservation_id) select distinct sid, x from unnest(p_guests) x;
  after := public.stay_snapshot(sid);
  if before is not null and before = after then return sid; end if;

  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes, via, admin_email)
  values (p_inv, case when before is null then 'stay_added' else 'stay_edited' end, p_editor, p_name,
          case when before is null then public.jsonb_added(after) else public.jsonb_diff(before, after) end, p_via, p_admin_email);
  return sid;
end $$;

create function public.travel_delete_stay(p_inv uuid, p_stay uuid, p_editor text, p_via text, p_admin_email text) returns void
language plpgsql security definer set search_path = public as $$
declare s travel_stays; snap jsonb;
begin
  select * into s from travel_stays where id = p_stay and invitation_id = p_inv for update;
  if not found then raise exception 'stay_not_found'; end if;
  snap := public.stay_snapshot(s.id);
  delete from travel_stays where id = s.id;
  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes, via, admin_email)
  values (p_inv, 'stay_removed', p_editor, s.name,
          (select coalesce(jsonb_object_agg(k, jsonb_build_object('from', v)), '{}'::jsonb) from jsonb_each(snap) e(k, v) where v <> 'null'::jsonb),
          p_via, p_admin_email);
end $$;

revoke all on function public.travel_save_flight(uuid, uuid, text, text, text, text, text, text, text, date, time, text, uuid[]) from public, anon, authenticated;
revoke all on function public.travel_delete_flight(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.travel_save_stay(uuid, uuid, text, text, text, text, text, text, date, date, text, uuid[]) from public, anon, authenticated;
revoke all on function public.travel_delete_stay(uuid, uuid, text, text, text) from public, anon, authenticated;

-- ---------- Invitation links (same signatures as before, now using the shared functions) ----------
create or replace function public.save_invitation_flight(
  p_id text, p_code text, p_flight uuid, p_editor text, p_direction text, p_airline text, p_flight_no text,
  p_airport text, p_date date, p_time time, p_notes text, p_passengers uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv invitations;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  return public.travel_save_flight(inv.id, p_flight, btrim(p_editor), 'link', null,
    p_direction, p_airline, p_flight_no, p_airport, p_date, p_time, p_notes, p_passengers);
end $$;

create or replace function public.delete_invitation_flight(p_id text, p_code text, p_flight uuid, p_editor text) returns void
language plpgsql security definer set search_path = public as $$
declare inv invitations;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  perform public.travel_delete_flight(inv.id, p_flight, btrim(p_editor), 'link', null);
end $$;

create or replace function public.save_invitation_stay(
  p_id text, p_code text, p_stay uuid, p_editor text, p_name text, p_address text, p_map_url text,
  p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv invitations;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  return public.travel_save_stay(inv.id, p_stay, btrim(p_editor), 'link', null,
    p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_guests);
end $$;

create or replace function public.delete_invitation_stay(p_id text, p_code text, p_stay uuid, p_editor text) returns void
language plpgsql security definer set search_path = public as $$
declare inv invitations;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  perform public.travel_delete_stay(inv.id, p_stay, btrim(p_editor), 'link', null);
end $$;

-- ---------- Admin ----------
/** The signed-in admin's email, for the history. Raises unless the caller is an admin. */
create function public.admin_actor() returns text
language plpgsql stable security definer set search_path = public, auth as $$
declare v text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select email into v from auth.users where id = auth.uid();
  return coalesce(v, 'admin');
end $$;
revoke all on function public.admin_actor() from public, anon, authenticated;

/** Locks an invitation (any status, including public RSVPs) for an admin write. */
create function public.admin_invitation(p_invitation uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select id into v from invitations where id = p_invitation for update;
  if v is null then raise exception 'invalid_invitation'; end if;
  return v;
end $$;
revoke all on function public.admin_invitation(uuid) from public, anon, authenticated;

/** Same view guests see on their invitation page, for admins (no link needed). */
create function public.admin_get_invitation(p_invitation uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select public.get_invitation(i.id::text, i.code) into v from invitations i where i.id = p_invitation;
  return v;
end $$;
grant execute on function public.admin_get_invitation(uuid) to authenticated;

create function public.admin_save_flight(
  p_invitation uuid, p_flight uuid, p_direction text, p_airline text, p_flight_no text,
  p_airport text, p_date date, p_time time, p_notes text, p_passengers uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare who text := public.admin_actor();
begin
  return public.travel_save_flight(public.admin_invitation(p_invitation), p_flight, 'JCI Davao', 'admin', who,
    p_direction, p_airline, p_flight_no, p_airport, p_date, p_time, p_notes, p_passengers);
end $$;
grant execute on function public.admin_save_flight(uuid, uuid, text, text, text, text, date, time, text, uuid[]) to authenticated;

create function public.admin_delete_flight(p_invitation uuid, p_flight uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who text := public.admin_actor();
begin
  perform public.travel_delete_flight(public.admin_invitation(p_invitation), p_flight, 'JCI Davao', 'admin', who);
end $$;
grant execute on function public.admin_delete_flight(uuid, uuid) to authenticated;

create function public.admin_save_stay(
  p_invitation uuid, p_stay uuid, p_name text, p_address text, p_map_url text,
  p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare who text := public.admin_actor();
begin
  return public.travel_save_stay(public.admin_invitation(p_invitation), p_stay, 'JCI Davao', 'admin', who,
    p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_guests);
end $$;
grant execute on function public.admin_save_stay(uuid, uuid, text, text, text, date, date, text, uuid[]) to authenticated;

create function public.admin_delete_stay(p_invitation uuid, p_stay uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who text := public.admin_actor();
begin
  perform public.travel_delete_stay(public.admin_invitation(p_invitation), p_stay, 'JCI Davao', 'admin', who);
end $$;
grant execute on function public.admin_delete_stay(uuid, uuid) to authenticated;

-- ---------- Hardening: helper functions are not part of the public API ----------
-- (Supabase grants EXECUTE on new functions to anon/authenticated by default.)
revoke all on function public.capacity_used() from public, anon;
revoke all on function public.flight_snapshot(uuid), public.stay_snapshot(uuid) from public, anon, authenticated;
revoke all on function public.invite_for_write(text, text, text) from public, anon, authenticated;
revoke all on function public.check_invite_people(uuid, uuid[], text) from public, anon, authenticated;
revoke all on function public.session_email(text) from public, anon, authenticated;
revoke all on function public.approve_reservation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.approve_reservation(uuid, uuid) to service_role;

-- Admin-only functions already check is_admin(); also refuse them to signed-out visitors outright.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'admin\_%' or p.proname = 'checkin_ticket')
      and p.proname not in ('admin_actor', 'admin_invitation')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
