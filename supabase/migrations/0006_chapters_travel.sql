-- Chapters tracker, invitation region / default chapter, and travel details (flights + accommodation)
-- that link holders fill in on the same invitation page.

-- ---------- Regions ----------
-- Philippine region codes, plus INTL for guests from outside the Philippines. XI = Davao Region.
create function public.region_codes() returns text[]
language sql immutable as $$
  select array['NCR','CAR','I','II','III','IV-A','IV-B','V','VI','NIR','VII','VIII','IX','X','XI','XII','XIII','BARMM','INTL']
$$;

-- ---------- Chapters tracker ----------
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  region text not null check (region = any (public.region_codes())),
  city text check (char_length(city) <= 80),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create unique index chapters_name_key on public.chapters (lower(name));
insert into public.chapters (name, region, city) values ('JCI Davao', 'XI', 'Davao City');

alter table public.chapters enable row level security;
create policy chapters_admin_select on public.chapters for select to authenticated using (public.is_admin());
create policy chapters_admin_insert on public.chapters for insert to authenticated with check (public.is_admin());
create policy chapters_admin_update on public.chapters for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy chapters_admin_delete on public.chapters for delete to authenticated using (public.is_admin());
revoke all on public.chapters from anon;
grant select, insert, update, delete on public.chapters to authenticated, service_role;

-- Invitations get a region (Davao Region = no travel details asked) and a default chapter.
alter table public.invitations
  add column chapter_id uuid references public.chapters(id) on delete set null,
  add column region text not null default 'XI' check (region = any (public.region_codes()));
alter table public.reservations
  add column chapter_id uuid references public.chapters(id) on delete set null;

-- ---------- Travel ----------
create table public.travel_flights (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  direction text not null check (direction in ('arrival','departure')),
  airline text check (char_length(airline) <= 80),
  flight_no text not null check (char_length(flight_no) between 2 and 12),
  airport text check (char_length(airport) <= 80),   -- arrival: flying from; departure: flying to
  flight_date date not null,
  flight_time time,                                  -- local time
  notes text check (char_length(notes) <= 300),
  met_at timestamptz,                                -- admin: guests welcomed at the airport
  updated_by text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index travel_flights_inv_idx on public.travel_flights (invitation_id);
create index travel_flights_when_idx on public.travel_flights (direction, flight_date, flight_time);

create table public.travel_flight_passengers (
  flight_id uuid not null references public.travel_flights(id) on delete cascade,
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  primary key (flight_id, reservation_id)
);
create index travel_flight_passengers_res_idx on public.travel_flight_passengers (reservation_id);

create table public.travel_stays (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  address text not null check (char_length(address) between 3 and 300),
  map_url text check (char_length(map_url) <= 500),
  check_in date,
  check_out date,
  notes text check (char_length(notes) <= 300),
  updated_by text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (check_in is null or check_out is null or check_out >= check_in)
);
create index travel_stays_inv_idx on public.travel_stays (invitation_id);

create table public.travel_stay_guests (
  stay_id uuid not null references public.travel_stays(id) on delete cascade,
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  primary key (stay_id, reservation_id)
);
create index travel_stay_guests_res_idx on public.travel_stay_guests (reservation_id);

alter table public.travel_flights enable row level security;
alter table public.travel_flight_passengers enable row level security;
alter table public.travel_stays enable row level security;
alter table public.travel_stay_guests enable row level security;
create policy flights_admin_select on public.travel_flights for select to authenticated using (public.is_admin());
create policy flights_admin_update on public.travel_flights for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy fpax_admin_select on public.travel_flight_passengers for select to authenticated using (public.is_admin());
create policy stays_admin_select on public.travel_stays for select to authenticated using (public.is_admin());
create policy sguest_admin_select on public.travel_stay_guests for select to authenticated using (public.is_admin());
revoke all on public.travel_flights, public.travel_flight_passengers, public.travel_stays, public.travel_stay_guests from anon;
grant select on public.travel_flights, public.travel_flight_passengers, public.travel_stays, public.travel_stay_guests to authenticated;
grant update (met_at) on public.travel_flights to authenticated;      -- admins only mark "welcomed"
grant select, insert, update, delete on public.travel_flights, public.travel_flight_passengers,
  public.travel_stays, public.travel_stay_guests to service_role;

-- ---------- History: travel edits are logged on the invitation ----------
alter table public.reservation_history alter column reservation_id drop not null;
alter table public.reservation_history drop constraint reservation_history_action_check;
alter table public.reservation_history add constraint reservation_history_action_check check (action in (
  'claimed','edited','cancelled','flight_added','flight_edited','flight_removed','stay_added','stay_edited','stay_removed'));

/** {"field": {"from": old, "to": new}} for keys whose values differ. */
create function public.jsonb_diff(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', a -> k, 'to', b -> k)), '{}'::jsonb)
  from (select jsonb_object_keys(coalesce(a, '{}'::jsonb) || coalesce(b, '{}'::jsonb)) as k) s
  where (a -> k) is distinct from (b -> k);
$$;

create function public.flight_snapshot(p_flight uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'direction', f.direction, 'airline', f.airline, 'flight_no', f.flight_no, 'airport', f.airport,
    'date', f.flight_date, 'time', to_char(f.flight_time, 'HH24:MI'), 'notes', f.notes,
    'passengers', (select string_agg(r.name, ', ' order by r.name) from travel_flight_passengers p
                   join reservations r on r.id = p.reservation_id
                   where p.flight_id = f.id and r.status in ('pending','approved')))
  from travel_flights f where f.id = p_flight;
$$;

create function public.stay_snapshot(p_stay uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', s.name, 'address', s.address, 'map_url', s.map_url, 'check_in', s.check_in, 'check_out', s.check_out, 'notes', s.notes,
    'guests', (select string_agg(r.name, ', ' order by r.name) from travel_stay_guests g
               join reservations r on r.id = g.reservation_id
               where g.stay_id = s.id and r.status in ('pending','approved')))
  from travel_stays s where s.id = p_stay;
$$;

/** History entry for something newly added: every non-empty value as {"to": value}. */
create function public.jsonb_added(a jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('to', v)), '{}'::jsonb)
  from jsonb_each(coalesce(a, '{}'::jsonb)) e(k, v) where v <> 'null'::jsonb;
$$;

revoke all on function public.flight_snapshot(uuid), public.stay_snapshot(uuid) from public, anon, authenticated;

-- ---------- Shared validation for invitation-link writes ----------
create function public.invite_for_write(p_id text, p_code text, p_editor text) returns invitations
language plpgsql security definer set search_path = public as $$
declare inv invitations;
begin
  if char_length(btrim(coalesce(p_editor,''))) not between 2 and 120 then raise exception 'invalid_editor'; end if;
  select * into inv from invitations where id::text = p_id and code = p_code for update;
  if not found then raise exception 'invalid_invitation'; end if;
  if inv.status <> 'active' then raise exception 'invitation_closed'; end if;
  return inv;
end $$;
revoke all on function public.invite_for_write(text, text, text) from public, anon, authenticated;

create function public.check_invite_people(p_invitation uuid, p_people uuid[], p_error text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_people is null or cardinality(p_people) = 0 then raise exception 'no_people'; end if;
  if exists (select 1 from unnest(p_people) x(pid) where not exists (
      select 1 from reservations r where r.id = x.pid and r.invitation_id = p_invitation and r.status in ('pending','approved'))) then
    raise exception '%', p_error;
  end if;
end $$;
revoke all on function public.check_invite_people(uuid, uuid[], text) from public, anon, authenticated;

-- ---------- Public: flights ----------
create function public.save_invitation_flight(
  p_id text, p_code text, p_flight uuid, p_editor text, p_direction text, p_airline text, p_flight_no text,
  p_airport text, p_date date, p_time time, p_notes text, p_passengers uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv invitations; fid uuid; before jsonb; after jsonb;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  p_editor := btrim(p_editor);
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
  perform public.check_invite_people(inv.id, p_passengers, 'invalid_passengers');

  if p_flight is null then
    insert into travel_flights (invitation_id, direction, airline, flight_no, airport, flight_date, flight_time, notes, updated_by)
    values (inv.id, p_direction, p_airline, p_flight_no, p_airport, p_date, p_time, p_notes, p_editor)
    returning id into fid;
  else
    select id into fid from travel_flights where id = p_flight and invitation_id = inv.id for update;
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

  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes)
  values (inv.id, case when before is null then 'flight_added' else 'flight_edited' end, p_editor,
          initcap(p_direction) || ' · ' || p_flight_no,
          case when before is null then public.jsonb_added(after) else public.jsonb_diff(before, after) end);
  return fid;
end $$;
grant execute on function public.save_invitation_flight(text, text, uuid, text, text, text, text, text, date, time, text, uuid[]) to anon, authenticated;

create function public.delete_invitation_flight(p_id text, p_code text, p_flight uuid, p_editor text) returns void
language plpgsql security definer set search_path = public as $$
declare inv invitations; f travel_flights; snap jsonb;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  select * into f from travel_flights where id = p_flight and invitation_id = inv.id for update;
  if not found then raise exception 'flight_not_found'; end if;
  snap := public.flight_snapshot(f.id);
  delete from travel_flights where id = f.id;
  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes)
  values (inv.id, 'flight_removed', btrim(p_editor), initcap(f.direction) || ' · ' || f.flight_no,
          (select coalesce(jsonb_object_agg(k, jsonb_build_object('from', v)), '{}'::jsonb) from jsonb_each(snap) e(k, v) where v <> 'null'::jsonb));
end $$;
grant execute on function public.delete_invitation_flight(text, text, uuid, text) to anon, authenticated;

-- ---------- Public: accommodation ----------
create function public.save_invitation_stay(
  p_id text, p_code text, p_stay uuid, p_editor text, p_name text, p_address text, p_map_url text,
  p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv invitations; sid uuid; before jsonb; after jsonb;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  p_editor := btrim(p_editor);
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
  perform public.check_invite_people(inv.id, p_guests, 'invalid_guests');

  if p_stay is null then
    insert into travel_stays (invitation_id, name, address, map_url, check_in, check_out, notes, updated_by)
    values (inv.id, p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_editor)
    returning id into sid;
  else
    select id into sid from travel_stays where id = p_stay and invitation_id = inv.id for update;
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

  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes)
  values (inv.id, case when before is null then 'stay_added' else 'stay_edited' end, p_editor, p_name,
          case when before is null then public.jsonb_added(after) else public.jsonb_diff(before, after) end);
  return sid;
end $$;
grant execute on function public.save_invitation_stay(text, text, uuid, text, text, text, text, date, date, text, uuid[]) to anon, authenticated;

create function public.delete_invitation_stay(p_id text, p_code text, p_stay uuid, p_editor text) returns void
language plpgsql security definer set search_path = public as $$
declare inv invitations; s travel_stays; snap jsonb;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  select * into s from travel_stays where id = p_stay and invitation_id = inv.id for update;
  if not found then raise exception 'stay_not_found'; end if;
  snap := public.stay_snapshot(s.id);
  delete from travel_stays where id = s.id;
  insert into reservation_history (invitation_id, action, actor_name, attendee_name, changes)
  values (inv.id, 'stay_removed', btrim(p_editor), s.name,
          (select coalesce(jsonb_object_agg(k, jsonb_build_object('from', v)), '{}'::jsonb) from jsonb_each(snap) e(k, v) where v <> 'null'::jsonb));
end $$;
grant execute on function public.delete_invitation_stay(text, text, uuid, text) to anon, authenticated;

-- ---------- Claims: chapter comes from the chapters list (default: the invitation's chapter) ----------
drop function public.claim_invitation(text, text, text, text, text, text, text, text);
create function public.claim_invitation(
  p_id text, p_code text, p_name text, p_position text, p_chapter text, p_mobile text, p_email text, p_messenger text,
  p_chapter_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare inv invitations; claimed int; ref text; tries int := 0; ch_name text;
begin
  p_name := btrim(coalesce(p_name,'')); p_position := btrim(coalesce(p_position,''));
  p_chapter := btrim(coalesce(p_chapter,'')); p_mobile := btrim(coalesce(p_mobile,''));
  p_email := lower(btrim(coalesce(p_email,''))); p_messenger := nullif(btrim(coalesce(p_messenger,'')),'');
  if p_chapter_id is not null then
    select name into ch_name from chapters where id = p_chapter_id;
    if ch_name is null then raise exception 'invalid_chapter'; end if;
    p_chapter := ch_name;
  end if;
  if char_length(p_name) < 2 or char_length(p_name) > 120 then raise exception 'invalid_name'; end if;
  if char_length(p_position) < 2 or char_length(p_position) > 120 then raise exception 'invalid_position'; end if;
  if char_length(p_chapter) < 2 or char_length(p_chapter) > 160 then raise exception 'invalid_chapter'; end if;
  if p_mobile !~ '^\+?[0-9][0-9 ()-]{6,24}$' then raise exception 'invalid_mobile'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email'; end if;
  if p_messenger is not null and (p_messenger !~* '^https?://\S+$' or char_length(p_messenger) > 300) then
    raise exception 'invalid_messenger';
  end if;

  perform 1 from event_settings for update;                 -- same lock order as every seat-taking write
  select * into inv from invitations where id::text = p_id and code = p_code for update;
  if not found then raise exception 'invalid_invitation'; end if;
  if inv.status <> 'active' then raise exception 'invitation_closed'; end if;
  select count(*) into claimed from reservations where invitation_id = inv.id and status in ('pending','approved');
  if claimed >= inv.slots then raise exception 'invitation_full'; end if;
  if exists (select 1 from reservations where invitation_id = inv.id and email = p_email and status in ('pending','approved')) then
    raise exception 'already_claimed';
  end if;

  loop
    ref := 'IND-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
    begin
      insert into reservations (reference, name, email, local_org, chapter_id, position, seats, invitation_id, category, mobile, messenger)
      values (ref, p_name, p_email, p_chapter, p_chapter_id, p_position, 1, inv.id, inv.category, p_mobile, p_messenger);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref, 'id', (select id from reservations where reference = ref));
end $$;
grant execute on function public.claim_invitation(text, text, text, text, text, text, text, text, uuid) to anon, authenticated;

-- Edit: chapter from the list (p_chapter_id), or typed (p_chapter), or blank = keep current.
-- A replaced attendee is taken off the group's flights and accommodation.
drop function public.edit_invitation_claim(text, text, uuid, text, text, text, text, text, text, text);
create function public.edit_invitation_claim(
  p_id text, p_code text, p_reservation uuid, p_editor text,
  p_name text, p_position text, p_chapter text, p_mobile text, p_email text, p_messenger text,
  p_chapter_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv invitations; r reservations; person_changed boolean; changes jsonb := '{}'::jsonb;
  n_name text; n_email text; n_position text; n_chapter text; n_chapter_id uuid; n_mobile text; n_messenger text;
begin
  p_editor := btrim(coalesce(p_editor,''));
  if char_length(p_editor) < 2 or char_length(p_editor) > 120 then raise exception 'invalid_editor'; end if;

  perform 1 from event_settings for update;
  select * into inv from invitations where id::text = p_id and code = p_code for update;
  if not found then raise exception 'invalid_invitation'; end if;
  if inv.status <> 'active' then raise exception 'invitation_closed'; end if;
  select * into r from reservations where id = p_reservation and invitation_id = inv.id for update;
  if not found then raise exception 'claim_not_found'; end if;
  if r.status not in ('pending','approved') then raise exception 'claim_closed'; end if;
  if exists (select 1 from tickets where reservation_id = r.id and checked_in_at is not null) then
    raise exception 'already_checked_in';
  end if;

  n_name := btrim(coalesce(p_name,''));
  n_email := lower(btrim(coalesce(p_email,'')));
  person_changed := lower(n_name) <> lower(r.name) or n_email <> r.email;

  n_position := nullif(btrim(coalesce(p_position,'')),'');
  n_mobile := nullif(btrim(coalesce(p_mobile,'')),'');
  n_messenger := nullif(btrim(coalesce(p_messenger,'')),'');
  if p_chapter_id is not null then
    select name into n_chapter from chapters where id = p_chapter_id;
    if n_chapter is null then raise exception 'invalid_chapter'; end if;
    n_chapter_id := p_chapter_id;
  elsif nullif(btrim(coalesce(p_chapter,'')),'') is not null then
    n_chapter := btrim(p_chapter); n_chapter_id := null;
  else
    n_chapter := r.local_org; n_chapter_id := r.chapter_id;
  end if;
  if person_changed then
    if n_position is null then raise exception 'invalid_position'; end if;
    if n_mobile is null then raise exception 'invalid_mobile'; end if;
  else
    n_position := coalesce(n_position, r.position);
    n_mobile := coalesce(n_mobile, r.mobile);
    n_messenger := coalesce(n_messenger, r.messenger);
  end if;

  if char_length(n_name) < 2 or char_length(n_name) > 120 then raise exception 'invalid_name'; end if;
  if char_length(n_position) < 2 or char_length(n_position) > 120 then raise exception 'invalid_position'; end if;
  if char_length(n_chapter) < 2 or char_length(n_chapter) > 160 then raise exception 'invalid_chapter'; end if;
  if n_mobile is null or n_mobile !~ '^\+?[0-9][0-9 ()-]{6,24}$' then raise exception 'invalid_mobile'; end if;
  if n_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(n_email) > 200 then raise exception 'invalid_email'; end if;
  if n_messenger is not null and (n_messenger !~* '^https?://\S+$' or char_length(n_messenger) > 300) then
    raise exception 'invalid_messenger';
  end if;
  if exists (select 1 from reservations where invitation_id = inv.id and email = n_email and id <> r.id
             and status in ('pending','approved')) then
    raise exception 'already_claimed';
  end if;

  if n_name is distinct from r.name then changes := changes || jsonb_build_object('name', jsonb_build_object('from', r.name, 'to', n_name)); end if;
  if n_email is distinct from r.email then changes := changes || jsonb_build_object('email', jsonb_build_object('from', r.email, 'to', n_email)); end if;
  if n_position is distinct from r.position then changes := changes || jsonb_build_object('position', jsonb_build_object('from', r.position, 'to', n_position)); end if;
  if n_chapter is distinct from r.local_org then changes := changes || jsonb_build_object('chapter', jsonb_build_object('from', r.local_org, 'to', n_chapter)); end if;
  if n_mobile is distinct from r.mobile then changes := changes || jsonb_build_object('mobile', jsonb_build_object('from', r.mobile, 'to', n_mobile)); end if;
  if n_messenger is distinct from r.messenger then changes := changes || jsonb_build_object('messenger', jsonb_build_object('from', r.messenger, 'to', n_messenger)); end if;
  if changes = '{}'::jsonb and n_chapter_id is not distinct from r.chapter_id then
    return jsonb_build_object('changed', false, 'needs_review', false);
  end if;

  update reservations set name = n_name, email = n_email, position = n_position, local_org = n_chapter, chapter_id = n_chapter_id,
    mobile = n_mobile, messenger = n_messenger
  where id = r.id;

  if person_changed then
    delete from tickets where reservation_id = r.id;         -- old QR stops working
    delete from travel_flight_passengers where reservation_id = r.id;
    delete from travel_stay_guests where reservation_id = r.id;
    update reservations set status = 'pending', email_sent_at = null, email_error = null,
      reviewed_at = null, reviewed_by = null
    where id = r.id;
  end if;

  if changes <> '{}'::jsonb then
    insert into reservation_history (reservation_id, invitation_id, action, actor_name, attendee_name, changes)
    values (r.id, inv.id, 'edited', p_editor, n_name, changes);
  end if;
  return jsonb_build_object('changed', true, 'needs_review', person_changed and r.status = 'approved');
end $$;
grant execute on function public.edit_invitation_claim(text, text, uuid, text, text, text, text, text, text, text, uuid) to anon, authenticated;

-- ---------- Admin: invitations now carry a chapter and region ----------
drop function public.admin_save_invitation(uuid, text, text, text, text, int, text);
create function public.admin_save_invitation(
  p_id uuid, p_group text, p_category text, p_contact_name text, p_contact_email text, p_slots int, p_notes text,
  p_chapter_id uuid default null, p_region text default 'XI'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare e event_settings; inv invitations; claimed int := 0; current_share int := 0; available int; new_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  p_group := btrim(coalesce(p_group,''));
  p_contact_email := nullif(lower(btrim(coalesce(p_contact_email,''))),'');
  if char_length(p_group) < 2 or char_length(p_group) > 160 then raise exception 'invalid_group'; end if;
  if p_contact_email is not null and p_contact_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  if p_slots is null or p_slots < 1 then raise exception 'invalid_slots'; end if;
  if p_region is null or not (p_region = any (public.region_codes())) then raise exception 'invalid_region'; end if;
  if p_chapter_id is not null and not exists (select 1 from chapters where id = p_chapter_id) then raise exception 'invalid_chapter'; end if;

  select * into e from event_settings for update;
  if p_id is not null then
    select * into inv from invitations where id = p_id for update;
    if not found then raise exception 'not_found'; end if;
    select count(*) into claimed from reservations where invitation_id = p_id and status in ('pending','approved');
    if p_slots < claimed then raise exception 'slots_below_claimed:%', claimed; end if;
    current_share := case when inv.status = 'active' then greatest(inv.slots, claimed) else claimed end;
  end if;
  if p_id is null or inv.status = 'active' then
    available := e.capacity - (public.capacity_used() - current_share);
    if greatest(p_slots, claimed) > available then raise exception 'over_capacity:%', greatest(available, 0); end if;
  end if;

  if p_id is null then
    insert into invitations (group_name, category, contact_name, contact_email, slots, notes, created_by, chapter_id, region)
    values (p_group, p_category, nullif(btrim(p_contact_name),''), p_contact_email, p_slots, nullif(btrim(p_notes),''), auth.uid(),
            p_chapter_id, p_region)
    returning id into new_id;
    return new_id;
  end if;
  update invitations set group_name = p_group, category = p_category, contact_name = nullif(btrim(p_contact_name),''),
    contact_email = p_contact_email, slots = p_slots, notes = nullif(btrim(p_notes),''),
    chapter_id = p_chapter_id, region = p_region
  where id = p_id;
  update reservations set category = p_category where invitation_id = p_id;
  return p_id;
end $$;
grant execute on function public.admin_save_invitation(uuid, text, text, text, text, int, text, uuid, text) to authenticated;

-- ---------- Public: invitation view with chapters and travel ----------
-- Claimants: name, email, position and chapter (shown on flights and accommodation).
-- History: claim edits still show only name/email values; travel entries show full values
-- (the same details are already visible to link holders on the page).
create or replace function public.get_invitation(p_id text, p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'group_name', i.group_name, 'category', i.category, 'slots', i.slots, 'status', i.status,
    'region', i.region, 'travel', i.region <> 'XI',
    'chapter_id', i.chapter_id, 'chapter_name', (select name from chapters c where c.id = i.chapter_id),
    'chapters', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'region', c.region) order by c.name)
                          from chapters c), '[]'::jsonb),
    'claimed', (select count(*) from reservations r where r.invitation_id = i.id and r.status in ('pending','approved')),
    'event', (select jsonb_build_object('title', title, 'venue', venue, 'starts_at', starts_at) from event_settings),
    'claimants', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', r.id, 'name', r.name, 'email', r.email, 'position', r.position,
          'chapter', r.local_org, 'chapter_id', r.chapter_id,
          'checked_in', exists (select 1 from tickets t where t.reservation_id = r.id and t.checked_in_at is not null),
          'last_edit', (select jsonb_build_object('by', h.actor_name, 'at', h.created_at)
                        from reservation_history h where h.reservation_id = r.id and h.action = 'edited'
                        order by h.created_at desc limit 1))
        order by r.created_at)
      from reservations r where r.invitation_id = i.id and r.status in ('pending','approved')), '[]'::jsonb),
    'flights', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', f.id, 'direction', f.direction, 'airline', f.airline, 'flight_no', f.flight_no, 'airport', f.airport,
          'date', f.flight_date, 'time', to_char(f.flight_time, 'HH24:MI'), 'notes', f.notes,
          'updated_by', f.updated_by, 'updated_at', f.updated_at,
          'people', coalesce((select jsonb_agg(p.reservation_id) from travel_flight_passengers p
                              join reservations r on r.id = p.reservation_id
                              where p.flight_id = f.id and r.status in ('pending','approved')), '[]'::jsonb))
        order by f.flight_date, f.flight_time nulls last, f.created_at)
      from travel_flights f where f.invitation_id = i.id), '[]'::jsonb),
    'stays', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', s.id, 'name', s.name, 'address', s.address, 'map_url', s.map_url,
          'check_in', s.check_in, 'check_out', s.check_out, 'notes', s.notes,
          'updated_by', s.updated_by, 'updated_at', s.updated_at,
          'people', coalesce((select jsonb_agg(g.reservation_id) from travel_stay_guests g
                              join reservations r on r.id = g.reservation_id
                              where g.stay_id = s.id and r.status in ('pending','approved')), '[]'::jsonb))
        order by s.check_in nulls last, s.created_at)
      from travel_stays s where s.invitation_id = i.id), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
          'action', h.action, 'by', h.actor_name, 'at', h.created_at, 'attendee', h.attendee_name,
          'fields', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(h.changes) k),
          'name', h.changes -> 'name', 'email', h.changes -> 'email', 'reason', h.changes -> 'reason' ->> 'to',
          'details', case when h.action like 'flight%' or h.action like 'stay%' then h.changes end)
        order by h.created_at desc)
      from reservation_history h
      where h.invitation_id = i.id), '[]'::jsonb))
  from invitations i
  where i.id::text = p_id and i.code = p_code;
$$;
