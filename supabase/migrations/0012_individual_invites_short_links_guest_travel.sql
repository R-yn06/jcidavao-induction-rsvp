-- Individual invitations remain independent of chapter records. Short codes are
-- separate from the existing invitation secret so legacy links keep working.
alter table public.invitations
  add column invitation_type text not null default 'chapter'
    check (invitation_type in ('chapter', 'individual')),
  add column short_code text;
alter table public.invitations
  add constraint invitations_individual_no_chapter
    check (invitation_type <> 'individual' or chapter_id is null);

create function public.generate_invitation_short_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  v text;
begin
  loop
    v := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
    exit when not exists (select 1 from public.invitations where short_code = v);
  end loop;
  return v;
end $$;

create function public.invitations_set_short_code() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.short_code is null or new.short_code = '' then
    new.short_code := public.generate_invitation_short_code();
  end if;
  return new;
end $$;

create trigger invitations_short_code before insert on public.invitations
  for each row execute function public.invitations_set_short_code();

update public.invitations
set short_code = public.generate_invitation_short_code()
where short_code is null;

alter table public.invitations
  alter column short_code set not null,
  add constraint invitations_short_code_format check (short_code ~ '^[0-9A-F]{20}$');
create unique index invitations_short_code_key on public.invitations (short_code);

-- Short links resolve internally to the existing long bearer secret. The
-- resolver returns invitation details only, not the database id or secret.
create function public.get_invitation_short(p_short_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  i public.invitations;
  v jsonb;
begin
  select * into i
  from public.invitations
  where short_code = upper(btrim(coalesce(p_short_code, '')));
  if not found then return null; end if;

  v := public.get_invitation(i.id::text, i.code);
  v := jsonb_set(v, '{invitation_type}', to_jsonb(i.invitation_type), true);
  v := jsonb_set(v, '{stays}', coalesce((
    select jsonb_agg(x.item || jsonb_build_object('accommodation_type', s.accommodation_type))
    from jsonb_array_elements(coalesce(v->'stays', '[]'::jsonb)) x(item)
    join public.travel_stays s on s.id::text = x.item->>'id'
  ), '[]'::jsonb), true);
  return v;
end $$;
grant execute on function public.get_invitation_short(text) to anon, authenticated;

create function public.invitation_from_short_code(p_short_code text) returns public.invitations
language plpgsql stable security definer set search_path = public as $$
declare i public.invitations;
begin
  select * into i from public.invitations
  where short_code = upper(btrim(coalesce(p_short_code, '')));
  if not found then raise exception 'invalid_invitation'; end if;
  return i;
end $$;
revoke all on function public.invitation_from_short_code(text) from public, anon, authenticated;

create or replace function public.admin_regenerate_invitation_code(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.invitations
  set code = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      short_code = public.generate_invitation_short_code()
  where id = p_id;
end $$;
grant execute on function public.admin_regenerate_invitation_code(uuid) to authenticated;
revoke all on function public.admin_regenerate_invitation_code(uuid) from public, anon;

-- An individual invite is a one-person invitation, has no chapter association,
-- and requires a direct contact email.
create function public.admin_save_individual_invitation(
  p_id uuid, p_group text, p_category text, p_contact_name text, p_contact_email text,
  p_region text, p_notes text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e public.event_settings;
  inv public.invitations;
  claimed int := 0;
  current_share int := 0;
  available int;
  new_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  p_group := btrim(coalesce(p_group, ''));
  p_contact_email := lower(btrim(coalesce(p_contact_email, '')));
  if char_length(p_group) not between 2 and 160 then raise exception 'invalid_group'; end if;
  if p_contact_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_contact_email) > 200 then
    raise exception 'invalid_email';
  end if;
  if p_region is null or not (p_region = any (public.region_codes())) then raise exception 'invalid_region'; end if;
  if char_length(coalesce(p_notes, '')) > 1000 then raise exception 'invalid_notes'; end if;

  select * into e from public.event_settings for update;
  if p_id is not null then
    select * into inv from public.invitations where id = p_id for update;
    if not found or inv.is_public then raise exception 'not_found'; end if;
    select count(*) into claimed from public.reservations
      where invitation_id = p_id and status in ('pending', 'approved');
    if claimed > 1 then raise exception 'invalid_individual_invitation'; end if;
    if claimed > 0 and inv.invitation_type <> 'individual' then
      raise exception 'invitation_type_locked';
    end if;
    current_share := case when inv.status = 'active' then greatest(inv.slots, claimed) else claimed end;
  end if;
  if p_id is null or inv.status = 'active' then
    available := e.capacity - (public.capacity_used() - current_share);
    if greatest(1, claimed) > available then raise exception 'over_capacity:%', greatest(available, 0); end if;
  end if;

  if p_id is null then
    insert into public.invitations
      (group_name, category, contact_name, contact_email, slots, notes, created_by, chapter_id, region, invitation_type)
    values
      (p_group, p_category, coalesce(nullif(btrim(p_contact_name), ''), p_group), p_contact_email,
       1, nullif(btrim(p_notes), ''), auth.uid(), null, p_region, 'individual')
    returning id into new_id;
  else
    update public.invitations
    set group_name = p_group, category = p_category,
        contact_name = coalesce(nullif(btrim(p_contact_name), ''), p_group),
        contact_email = p_contact_email, slots = 1, notes = nullif(btrim(p_notes), ''),
        chapter_id = null, region = p_region, invitation_type = 'individual'
    where id = p_id;
    update public.reservations set category = p_category where invitation_id = p_id;
    new_id := p_id;
  end if;
  return jsonb_build_object('id', new_id, 'chapter', null, 'chapter_created', false);
end $$;
grant execute on function public.admin_save_individual_invitation(uuid, text, text, text, text, text, text) to authenticated;
revoke all on function public.admin_save_individual_invitation(uuid, text, text, text, text, text, text) from public, anon;

-- Individual claims cannot create or link chapters, even if a claimant submits
-- a chapter id directly rather than using the guest form.
create or replace function public.reservations_link_chapter() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.chapters; kind text;
begin
  select invitation_type into kind from public.invitations where id = new.invitation_id;
  if kind = 'individual' then
    new.local_org := 'Individual / Special';
    new.chapter_id := null;
    return new;
  end if;
  if new.chapter_id is null and new.local_org is not null then
    select * into c from public.chapters
    where public.chapter_key(name) = public.chapter_key(new.local_org) limit 1;
    if found then new.chapter_id := c.id; new.local_org := c.name; end if;
  end if;
  return new;
end $$;

create or replace function public.claim_invitation(
  p_id text, p_code text, p_name text, p_position text, p_chapter text, p_mobile text,
  p_email text, p_messenger text, p_chapter_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv public.invitations;
  claimed int;
  ref text;
  tries int := 0;
  ch_name text;
begin
  p_name := btrim(coalesce(p_name, ''));
  p_position := btrim(coalesce(p_position, ''));
  p_chapter := btrim(coalesce(p_chapter, ''));
  p_mobile := btrim(coalesce(p_mobile, ''));
  p_email := lower(btrim(coalesce(p_email, '')));
  p_messenger := nullif(btrim(coalesce(p_messenger, '')), '');

  select * into inv from public.invitations
  where id::text = p_id and code = p_code;
  if not found then raise exception 'invalid_invitation'; end if;

  if inv.invitation_type = 'individual' then
    if lower(p_name) <> lower(inv.group_name) then raise exception 'invitee_name_mismatch'; end if;
    p_chapter := 'Individual / Special';
    p_chapter_id := null;
  elsif inv.chapter_id is not null then
    p_chapter_id := inv.chapter_id;
    p_chapter := '';
  end if;
  if p_chapter_id is not null then
    select name into ch_name from public.chapters where id = p_chapter_id;
    if ch_name is null then raise exception 'invalid_chapter'; end if;
    p_chapter := ch_name;
  end if;
  if char_length(p_name) not between 2 and 120 then raise exception 'invalid_name'; end if;
  if char_length(p_position) not between 2 and 120 then raise exception 'invalid_position'; end if;
  if inv.invitation_type <> 'individual' and char_length(p_chapter) not between 2 and 160 then
    raise exception 'invalid_chapter';
  end if;
  if p_mobile !~ '^\+?[0-9][0-9 ()-]{6,24}$' then raise exception 'invalid_mobile'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email'; end if;
  if p_messenger is not null and (p_messenger !~* '^https?://\S+$' or char_length(p_messenger) > 300) then
    raise exception 'invalid_messenger';
  end if;

  perform 1 from public.event_settings for update;
  select * into inv from public.invitations where id = inv.id and code = p_code for update;
  if not found then raise exception 'invalid_invitation'; end if;
  if inv.status <> 'active' then raise exception 'invitation_closed'; end if;
  select count(*) into claimed from public.reservations
    where invitation_id = inv.id and status in ('pending', 'approved');
  if claimed >= inv.slots then raise exception 'invitation_full'; end if;
  if exists (select 1 from public.reservations
      where invitation_id = inv.id and email = p_email and status in ('pending', 'approved')) then
    raise exception 'already_claimed';
  end if;

  loop
    ref := 'IND-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into public.reservations
        (reference, name, email, local_org, chapter_id, position, seats, invitation_id, category, mobile, messenger)
      values
        (ref, p_name, p_email, p_chapter, p_chapter_id, p_position, 1, inv.id, inv.category, p_mobile, p_messenger);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref, 'id', (select id from public.reservations where reference = ref));
end $$;
grant execute on function public.claim_invitation(text, text, text, text, text, text, text, text, uuid) to anon, authenticated;

-- Make only the identity/date fields nullable so a guest can save unfinalized
-- arrangements during claiming; existing admin travel forms can complete them.
alter table public.travel_flights alter column flight_no drop not null;
alter table public.travel_flights alter column flight_date drop not null;
alter table public.travel_flights drop constraint travel_flights_flight_no_check;
alter table public.travel_flights add constraint travel_flights_flight_no_check
  check (flight_no is null or char_length(flight_no) between 2 and 12);
alter table public.travel_stays alter column name drop not null;
alter table public.travel_stays alter column address drop not null;
alter table public.travel_stays drop constraint travel_stays_name_check;
alter table public.travel_stays drop constraint travel_stays_address_check;
alter table public.travel_stays add constraint travel_stays_name_check
  check (name is null or char_length(name) between 2 and 160);
alter table public.travel_stays add constraint travel_stays_address_check
  check (address is null or char_length(address) between 3 and 300);
alter table public.travel_stays
  add column accommodation_type text not null default 'other'
    check (accommodation_type in ('hotel', 'airbnb', 'other'));

-- Optional flight rows remain subject to the same validation, history and
-- attendee ownership checks as the existing full flight editor.
create function public.travel_save_flight_optional(
  p_inv uuid, p_editor text, p_direction text, p_airline text, p_flight_no text,
  p_airport text, p_date date, p_time time, p_notes text, p_person uuid
) returns uuid
language plpgsql security definer set search_path = public as $$
declare fid uuid; snap jsonb;
begin
  if p_direction not in ('arrival', 'departure') then raise exception 'invalid_direction'; end if;
  p_flight_no := nullif(upper(regexp_replace(btrim(coalesce(p_flight_no, '')), '\s+', ' ', 'g')), '');
  p_airline := nullif(btrim(coalesce(p_airline, '')), '');
  p_airport := nullif(btrim(coalesce(p_airport, '')), '');
  p_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if p_flight_no is not null and p_flight_no !~ '^[A-Z0-9]{2,3} ?[0-9]{1,4}[A-Z]?$' then raise exception 'invalid_flight_no'; end if;
  if char_length(coalesce(p_airline, '')) > 80 or char_length(coalesce(p_airport, '')) > 80
     or char_length(coalesce(p_notes, '')) > 300 then raise exception 'invalid_notes'; end if;
  if p_date is not null and (p_date < current_date - 30 or p_date > current_date + 730) then raise exception 'invalid_date'; end if;
  if p_flight_no is null and p_airline is null and p_airport is null and p_date is null and p_time is null and p_notes is null then
    return null;
  end if;
  perform public.check_invite_people(p_inv, array[p_person], 'invalid_passengers');
  insert into public.travel_flights
    (invitation_id, direction, airline, flight_no, airport, flight_date, flight_time, notes, updated_by)
  values
    (p_inv, p_direction, p_airline, p_flight_no, p_airport, p_date, p_time, p_notes, p_editor)
  returning id into fid;
  insert into public.travel_flight_passengers (flight_id, reservation_id) values (fid, p_person);
  snap := public.flight_snapshot(fid);
  insert into public.reservation_history (invitation_id, action, actor_name, attendee_name, changes, via)
  values (p_inv, 'flight_added', p_editor, initcap(p_direction) || coalesce(' · ' || p_flight_no, ''),
          public.jsonb_added(snap), 'link');
  return fid;
end $$;
revoke all on function public.travel_save_flight_optional(uuid, text, text, text, text, text, date, time, text, uuid) from public, anon, authenticated;

create function public.travel_save_stay_typed(
  p_inv uuid, p_stay uuid, p_editor text, p_via text, p_admin_email text,
  p_type text, p_name text, p_address text, p_map_url text, p_check_in date,
  p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; before jsonb; after jsonb;
begin
  p_name := nullif(btrim(coalesce(p_name, '')), '');
  p_address := nullif(btrim(coalesce(p_address, '')), '');
  p_map_url := nullif(btrim(coalesce(p_map_url, '')), '');
  p_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if p_type is null or p_type not in ('hotel', 'airbnb', 'other') then raise exception 'invalid_stay_type'; end if;
  if p_name is not null and char_length(p_name) not between 2 and 160 then raise exception 'invalid_stay_name'; end if;
  if p_address is not null and char_length(p_address) not between 3 and 300 then raise exception 'invalid_address'; end if;
  if p_map_url is not null and (p_map_url !~* '^https?://\S+$' or char_length(p_map_url) > 500) then raise exception 'invalid_map_url'; end if;
  if char_length(coalesce(p_notes, '')) > 300 then raise exception 'invalid_notes'; end if;
  if (p_check_in is not null and (p_check_in < current_date - 30 or p_check_in > current_date + 730))
     or (p_check_out is not null and (p_check_out < current_date - 30 or p_check_out > current_date + 730)) then raise exception 'invalid_date'; end if;
  if p_check_in is not null and p_check_out is not null and p_check_out < p_check_in then raise exception 'invalid_stay_dates'; end if;
  if p_name is null and p_address is null and p_map_url is null and p_check_in is null and p_check_out is null and p_notes is null then
    return null;
  end if;
  perform public.check_invite_people(p_inv, p_guests, 'invalid_guests');

  if p_stay is null then
    insert into public.travel_stays
      (invitation_id, accommodation_type, name, address, map_url, check_in, check_out, notes, updated_by)
    values (p_inv, p_type, p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_editor)
    returning id into sid;
  else
    select id into sid from public.travel_stays where id = p_stay and invitation_id = p_inv for update;
    if sid is null then raise exception 'stay_not_found'; end if;
    before := public.stay_snapshot(sid);
    update public.travel_stays set accommodation_type = p_type, name = p_name, address = p_address,
      map_url = p_map_url, check_in = p_check_in, check_out = p_check_out, notes = p_notes,
      updated_by = p_editor, updated_at = now()
    where id = sid;
    delete from public.travel_stay_guests where stay_id = sid;
  end if;
  insert into public.travel_stay_guests (stay_id, reservation_id)
    select distinct sid, x from unnest(p_guests) x;
  after := public.stay_snapshot(sid);
  if before is not null and before = after then return sid; end if;
  insert into public.reservation_history (invitation_id, action, actor_name, attendee_name, changes, via, admin_email)
  values (p_inv, case when before is null then 'stay_added' else 'stay_edited' end, p_editor, coalesce(p_name, 'Accommodation'),
          case when before is null then public.jsonb_added(after)
               else public.jsonb_diff(before, after) end,
          p_via, p_admin_email);
  return sid;
end $$;
revoke all on function public.travel_save_stay_typed(uuid, uuid, text, text, text, text, text, text, text, date, date, text, uuid[]) from public, anon, authenticated;

create or replace function public.stay_snapshot(p_stay uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'accommodation_type', s.accommodation_type, 'name', s.name, 'address', s.address, 'map_url', s.map_url,
    'check_in', s.check_in, 'check_out', s.check_out, 'notes', s.notes,
    'guests', (select string_agg(r.name, ', ' order by r.name) from public.travel_stay_guests g
               join public.reservations r on r.id = g.reservation_id
               where g.stay_id = s.id and r.status in ('pending', 'approved')))
  from public.travel_stays s where s.id = p_stay;
$$;
revoke all on function public.stay_snapshot(uuid) from public, anon, authenticated;

create function public.save_invitation_stay_typed(
  p_id text, p_code text, p_stay uuid, p_editor text, p_type text, p_name text,
  p_address text, p_map_url text, p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.invitations;
begin
  inv := public.invite_for_write(p_id, p_code, p_editor);
  return public.travel_save_stay_typed(inv.id, p_stay, btrim(p_editor), 'link', null, p_type,
    p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_guests);
end $$;
grant execute on function public.save_invitation_stay_typed(text, text, uuid, text, text, text, text, text, date, date, text, uuid[]) to anon, authenticated;

create function public.admin_save_stay_typed(
  p_invitation uuid, p_stay uuid, p_type text, p_name text, p_address text, p_map_url text,
  p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare who text := public.admin_actor();
begin
  return public.travel_save_stay_typed(public.admin_invitation(p_invitation), p_stay, 'JCI Davao', 'admin', who,
    p_type, p_name, p_address, p_map_url, p_check_in, p_check_out, p_notes, p_guests);
end $$;
grant execute on function public.admin_save_stay_typed(uuid, uuid, text, text, text, text, date, date, text, uuid[]) to authenticated;
revoke all on function public.admin_save_stay_typed(uuid, uuid, text, text, text, text, date, date, text, uuid[]) from public, anon;

-- Claim and optional travel writes are one database transaction. Any invalid
-- travel value rolls back the claim instead of leaving a success-shaped partial save.
create function public.claim_invitation_with_travel(
  p_id text, p_code text, p_name text, p_position text, p_chapter text, p_mobile text,
  p_email text, p_messenger text, p_chapter_id uuid, p_travel jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  result jsonb;
  inv public.invitations;
  rid uuid;
  x jsonb;
  v_flight_no text;
  v_airline text;
  v_airport text;
  v_notes text;
  v_date date;
  v_time time;
  v_name text;
  v_address text;
  v_map_url text;
  v_check_in date;
  v_check_out date;
  v_type text;
  v_direction text;
begin
  result := public.claim_invitation(p_id, p_code, p_name, p_position, p_chapter, p_mobile, p_email, p_messenger, p_chapter_id);
  rid := (result->>'id')::uuid;
  select * into inv from public.invitations where id::text = p_id and code = p_code;

  foreach v_direction in array array['arrival', 'departure']
  loop
    x := p_travel->v_direction;
    if jsonb_typeof(x) = 'object' then
      v_flight_no := nullif(upper(regexp_replace(btrim(coalesce(x->>'flight_no', '')), '\s+', ' ', 'g')), '');
      v_airline := nullif(btrim(coalesce(x->>'airline', '')), '');
      v_airport := nullif(btrim(coalesce(x->>'airport', '')), '');
      v_notes := nullif(btrim(coalesce(x->>'notes', '')), '');
      v_date := nullif(x->>'date', '')::date;
      v_time := nullif(x->>'time', '')::time;
      perform public.travel_save_flight_optional(inv.id, p_name, v_direction,
        v_airline, v_flight_no, v_airport, v_date, v_time, v_notes, rid);
    end if;
  end loop;

  x := p_travel->'stay';
  if jsonb_typeof(x) = 'object' then
    v_type := coalesce(nullif(x->>'type', ''), 'other');
    v_name := nullif(btrim(coalesce(x->>'name', '')), '');
    v_address := nullif(btrim(coalesce(x->>'address', '')), '');
    v_map_url := nullif(btrim(coalesce(x->>'map_url', '')), '');
    v_check_in := nullif(x->>'check_in', '')::date;
    v_check_out := nullif(x->>'check_out', '')::date;
    v_notes := nullif(btrim(coalesce(x->>'notes', '')), '');
    perform public.travel_save_stay_typed(inv.id, null, p_name, 'link', null, v_type,
      v_name, v_address, v_map_url, v_check_in, v_check_out, v_notes, array[rid]);
  end if;
  return result;
end $$;
grant execute on function public.claim_invitation_with_travel(text, text, text, text, text, text, text, text, uuid, jsonb) to anon, authenticated;

-- Short-link wrappers keep invitation UUIDs and the legacy bearer secret out of
-- the shareable URL and the resolver response.
create function public.claim_invitation_short_with_travel(
  p_short_code text, p_name text, p_position text, p_chapter text, p_mobile text,
  p_email text, p_messenger text, p_chapter_id uuid, p_travel jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  return public.claim_invitation_with_travel(i.id::text, i.code, p_name, p_position, p_chapter, p_mobile,
    p_email, p_messenger, p_chapter_id, p_travel) - 'id';
end $$;
grant execute on function public.claim_invitation_short_with_travel(text, text, text, text, text, text, text, uuid, jsonb) to anon, authenticated;

create function public.edit_invitation_claim_short(
  p_short_code text, p_reservation uuid, p_editor text, p_name text, p_position text,
  p_chapter text, p_mobile text, p_email text, p_messenger text, p_chapter_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  return public.edit_invitation_claim(i.id::text, i.code, p_reservation, p_editor, p_name, p_position,
    p_chapter, p_mobile, p_email, p_messenger, p_chapter_id);
end $$;
grant execute on function public.edit_invitation_claim_short(text, uuid, text, text, text, text, text, text, text, uuid) to anon, authenticated;

create function public.cancel_invitation_claim_short(
  p_short_code text, p_reservation uuid, p_editor text, p_reason text
) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  perform public.cancel_invitation_claim(i.id::text, i.code, p_reservation, p_editor, p_reason);
end $$;
grant execute on function public.cancel_invitation_claim_short(text, uuid, text, text) to anon, authenticated;

create function public.save_invitation_flight_short(
  p_short_code text, p_flight uuid, p_editor text, p_direction text, p_airline text, p_flight_no text,
  p_airport text, p_date date, p_time time, p_notes text, p_passengers uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  return public.save_invitation_flight(i.id::text, i.code, p_flight, p_editor, p_direction, p_airline,
    p_flight_no, p_airport, p_date, p_time, p_notes, p_passengers);
end $$;
grant execute on function public.save_invitation_flight_short(text, uuid, text, text, text, text, text, date, time, text, uuid[]) to anon, authenticated;

create function public.delete_invitation_flight_short(p_short_code text, p_flight uuid, p_editor text) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  perform public.delete_invitation_flight(i.id::text, i.code, p_flight, p_editor);
end $$;
grant execute on function public.delete_invitation_flight_short(text, uuid, text) to anon, authenticated;

create function public.save_invitation_stay_short(
  p_short_code text, p_stay uuid, p_editor text, p_type text, p_name text, p_address text,
  p_map_url text, p_check_in date, p_check_out date, p_notes text, p_guests uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  return public.save_invitation_stay_typed(i.id::text, i.code, p_stay, p_editor, p_type, p_name,
    p_address, p_map_url, p_check_in, p_check_out, p_notes, p_guests);
end $$;
grant execute on function public.save_invitation_stay_short(text, uuid, text, text, text, text, text, date, date, text, uuid[]) to anon, authenticated;

create function public.delete_invitation_stay_short(p_short_code text, p_stay uuid, p_editor text) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invitations;
begin
  i := public.invitation_from_short_code(p_short_code);
  perform public.delete_invitation_stay(i.id::text, i.code, p_stay, p_editor);
end $$;
grant execute on function public.delete_invitation_stay_short(text, uuid, text) to anon, authenticated;

-- Keep approval from turning an individual invitee's display organization
-- into a chapter tracker record.
create or replace function public.approve_reservation(p_id uuid, p_admin uuid) returns int
language plpgsql security definer set search_path = public as $$
declare r public.reservations; n int; v_region text; v_ch uuid; v_type text;
begin
  select * into r from public.reservations where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status in ('declined', 'cancelled') then raise exception 'not_approvable'; end if;
  if r.status = 'pending' then
    update public.reservations set status = 'approved', reviewed_at = now(), reviewed_by = p_admin where id = p_id;
  end if;
  select invitation_type into v_type from public.invitations where id = r.invitation_id;
  if v_type is distinct from 'individual' and r.chapter_id is null and public.chapter_key(r.local_org) <> '' then
    select region into v_region from public.invitations where id = r.invitation_id;
    select id into v_ch from public.chapters where public.chapter_key(name) = public.chapter_key(r.local_org);
    if v_ch is null then
      insert into public.chapters (name, region) values (r.local_org, coalesce(v_region, 'XI')) returning id into v_ch;
    end if;
    update public.reservations set chapter_id = v_ch, local_org = (select name from public.chapters where id = v_ch) where id = p_id;
  end if;
  insert into public.tickets (reservation_id, ticket_no, code)
    select p_id, g, replace(gen_random_uuid()::text, '-', '') from generate_series(1, r.seats) g
    on conflict (reservation_id, ticket_no) do nothing;
  select count(*) into n from public.tickets where reservation_id = p_id;
  return n;
end $$;
revoke all on function public.approve_reservation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.approve_reservation(uuid, uuid) to service_role;

-- Update existing admin invitation view to include the stay type and keep the
-- new credential resolver usable by the admin travel editor.
create or replace function public.admin_get_invitation(p_invitation uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; i public.invitations;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into i from public.invitations where id = p_invitation;
  if not found then return null; end if;
  v := public.get_invitation(i.id::text, i.code);
  v := jsonb_set(v, '{invitation_type}', to_jsonb(i.invitation_type), true);
  v := jsonb_set(v, '{stays}', coalesce((
    select jsonb_agg(x.item || jsonb_build_object('accommodation_type', s.accommodation_type))
    from jsonb_array_elements(coalesce(v->'stays', '[]'::jsonb)) x(item)
    join public.travel_stays s on s.id::text = x.item->>'id'
  ), '[]'::jsonb), true);
  return v;
end $$;
grant execute on function public.admin_get_invitation(uuid) to authenticated;

-- My RSVP and public RSVP creation return the short code for app-generated links.
create or replace function public.my_rsvps(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_email text;
begin
  v_email := public.session_email(p_token);
  if v_email is null then raise exception 'not_verified'; end if;
  return jsonb_build_object('email', v_email, 'rsvps', coalesce((
    select jsonb_agg(jsonb_build_object(
      'reference', r.reference, 'name', r.name, 'position', r.position,
      'chapter', case when i.invitation_type = 'individual' then '' else r.local_org end,
      'status', r.status, 'created_at', r.created_at, 'is_public', coalesce(i.is_public, true),
      'group_name', i.group_name, 'region', i.region, 'travel', coalesce(i.region <> 'XI', false),
      'short_code', case when i.status = 'active' then i.short_code end,
      'checked_in', exists (select 1 from public.tickets t where t.reservation_id = r.id and t.checked_in_at is not null))
      order by r.created_at desc)
    from public.reservations r left join public.invitations i on i.id = r.invitation_id
    where r.email = v_email and r.status in ('pending', 'approved')), '[]'::jsonb));
end $$;
grant execute on function public.my_rsvps(text) to anon, authenticated;

create or replace function public.submit_public_rsvp(
  p_token text, p_name text, p_position text, p_chapter text, p_chapter_id uuid,
  p_region text, p_mobile text, p_messenger text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e public.event_settings; v_email text; v_chapter text; v_chapter_id uuid;
  inv_id uuid; inv_short text; ref text; tries int := 0;
begin
  v_email := public.session_email(p_token);
  if v_email is null then raise exception 'not_verified'; end if;
  p_name := btrim(coalesce(p_name, '')); p_position := btrim(coalesce(p_position, ''));
  p_mobile := btrim(coalesce(p_mobile, '')); p_messenger := nullif(btrim(coalesce(p_messenger, '')), '');
  if p_chapter_id is not null then
    select name into v_chapter from public.chapters where id = p_chapter_id;
    if v_chapter is null then raise exception 'invalid_chapter'; end if;
    v_chapter_id := p_chapter_id;
  else
    v_chapter := public.chapter_display(p_chapter);
  end if;
  if char_length(p_name) not between 2 and 120 then raise exception 'invalid_name'; end if;
  if char_length(p_position) not between 2 and 120 then raise exception 'invalid_position'; end if;
  if char_length(v_chapter) not between 2 and 160 or public.chapter_key(v_chapter) = '' then raise exception 'invalid_chapter'; end if;
  if p_region is null or not (p_region = any (public.region_codes())) then raise exception 'invalid_region'; end if;
  if p_mobile !~ '^\+?[0-9][0-9 ()-]{6,24}$' then raise exception 'invalid_mobile'; end if;
  if p_messenger is not null and (p_messenger !~* '^https?://\S+$' or char_length(p_messenger) > 300) then raise exception 'invalid_messenger'; end if;

  select * into e from public.event_settings for update;
  if not e.rsvp_open then raise exception 'rsvp_closed'; end if;
  if exists (select 1 from public.reservations r join public.invitations i on i.id = r.invitation_id
      where i.is_public and r.email = v_email and r.status in ('pending', 'approved')) then raise exception 'already_rsvped'; end if;
  if public.capacity_used() + 1 > e.capacity then raise exception 'full'; end if;
  insert into public.invitations (group_name, category, slots, region, is_public, notes)
    values (p_name, 'others', 1, p_region, true, 'Public RSVP')
    returning id, short_code into inv_id, inv_short;
  loop
    ref := 'IND-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into public.reservations
        (reference, name, email, local_org, chapter_id, position, seats, invitation_id, category, mobile, messenger)
      values (ref, p_name, v_email, v_chapter, v_chapter_id, p_position, 1, inv_id, 'others', p_mobile, p_messenger);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref, 'short_code', inv_short, 'travel', p_region <> 'XI');
end $$;
grant execute on function public.submit_public_rsvp(text, text, text, text, uuid, text, text, text) to anon, authenticated;

-- Helper implementations are callable only from their permission-checked wrappers.
revoke all on function public.generate_invitation_short_code() from public, anon, authenticated;
revoke all on function public.invitations_set_short_code() from public, anon, authenticated;
