-- Public RSVP: email verification first, the same questions as invitation links (chapter, region, mobile,
-- Messenger, travel), and a "My RSVP" page to return and edit. Chapters sync to the tracker on approval.
--
-- Each public RSVP becomes a private one-person invitation (is_public = true), so public guests get the same
-- edit / cancel / travel / history page as invitation claims, reachable only after verifying their email.

-- ---------- Email verification ----------
create table public.email_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,                 -- sha256 hex of the 6-digit code
  ip_hash text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index email_codes_email_idx on public.email_codes (email, created_at desc);
create index email_codes_ip_idx on public.email_codes (ip_hash, created_at desc);

create table public.email_sessions (
  token_hash text primary key,             -- sha256 hex of the session token (the token itself is never stored)
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index email_sessions_email_idx on public.email_sessions (email);

alter table public.email_codes enable row level security;
alter table public.email_sessions enable row level security;
revoke all on public.email_codes, public.email_sessions from anon, authenticated;
grant select, insert, update, delete on public.email_codes, public.email_sessions to service_role;

create function public.sha256_hex(t text) returns text
language sql immutable as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;

/** Checks the latest code for an email. Returns {token, email} (session valid 30 days) or {error, attempts_left}. */
create function public.verify_email_code(p_email text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c email_codes; token text;
begin
  p_email := lower(btrim(coalesce(p_email, ''))); p_code := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  select * into c from email_codes where email = p_email and used_at is null order by created_at desc limit 1 for update;
  if not found then raise exception 'no_code'; end if;
  if c.expires_at < now() then raise exception 'code_expired'; end if;
  if c.attempts >= 5 then raise exception 'too_many_attempts'; end if;
  if public.sha256_hex(p_code) <> c.code_hash then
    -- Returned, not raised: raising would roll back the attempt counter.
    update email_codes set attempts = attempts + 1 where id = c.id;
    return jsonb_build_object('error', case when c.attempts + 1 >= 5 then 'too_many_attempts' else 'invalid_code' end,
                              'attempts_left', greatest(4 - c.attempts, 0));
  end if;
  update email_codes set used_at = now() where id = c.id;
  token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into email_sessions (token_hash, email, expires_at) values (public.sha256_hex(token), p_email, now() + interval '30 days');
  delete from email_sessions where expires_at < now();
  return jsonb_build_object('token', token, 'email', p_email);
end $$;
grant execute on function public.verify_email_code(text, text) to anon, authenticated;

create function public.session_email(p_token text) returns text
language sql stable security definer set search_path = public as $$
  select email from email_sessions where token_hash = public.sha256_hex(coalesce(p_token, '')) and expires_at > now()
$$;
revoke all on function public.session_email(text) from public, anon, authenticated;

create function public.end_email_session(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from email_sessions where token_hash = public.sha256_hex(coalesce(p_token, ''))
$$;
grant execute on function public.end_email_session(text) to anon, authenticated;

-- ---------- Personal invitations for public RSVPs ----------
alter table public.invitations add column is_public boolean not null default false;

-- A personal invitation holds only its claim (not a reserved slot), so a declined public RSVP frees the seat.
create or replace function public.capacity_used() returns int
language sql stable security definer set search_path = public as $$
  select (
    coalesce((select sum(seats) from reservations where invitation_id is null and status in ('pending','approved')), 0)
    + coalesce((select sum(case when i.status = 'active' and not i.is_public then greatest(i.slots, c.n) else c.n end)
        from invitations i
        cross join lateral (select count(*)::int as n from reservations r
                            where r.invitation_id = i.id and r.status in ('pending','approved')) c), 0)
  )::int;
$$;

create function public.public_chapters() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'region', region) order by name), '[]'::jsonb) from chapters
$$;
grant execute on function public.public_chapters() to anon, authenticated;

drop function if exists public.submit_rsvp(text, text, text, text);   -- replaced: public RSVPs now need a verified email

create function public.submit_public_rsvp(
  p_token text, p_name text, p_position text, p_chapter text, p_chapter_id uuid, p_region text, p_mobile text, p_messenger text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e event_settings; v_email text; v_chapter text; v_chapter_id uuid; inv_id uuid; inv_code text; ref text; tries int := 0;
begin
  v_email := public.session_email(p_token);
  if v_email is null then raise exception 'not_verified'; end if;
  p_name := btrim(coalesce(p_name, '')); p_position := btrim(coalesce(p_position, ''));
  p_mobile := btrim(coalesce(p_mobile, '')); p_messenger := nullif(btrim(coalesce(p_messenger, '')), '');
  if p_chapter_id is not null then
    select name into v_chapter from chapters where id = p_chapter_id;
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

  select * into e from event_settings for update;      -- same lock order as every seat-taking write
  if not e.rsvp_open then raise exception 'rsvp_closed'; end if;
  if exists (select 1 from reservations r join invitations i on i.id = r.invitation_id
             where i.is_public and r.email = v_email and r.status in ('pending','approved')) then
    raise exception 'already_rsvped';
  end if;
  if public.capacity_used() + 1 > e.capacity then raise exception 'full'; end if;

  insert into invitations (group_name, category, slots, region, is_public, notes)
  values (p_name, 'others', 1, p_region, true, 'Public RSVP')
  returning id, code into inv_id, inv_code;
  loop
    ref := 'IND-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into reservations (reference, name, email, local_org, chapter_id, position, seats, invitation_id, category, mobile, messenger)
      values (ref, p_name, v_email, v_chapter, v_chapter_id, p_position, 1, inv_id, 'others', p_mobile, p_messenger);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref, 'invitation', inv_id, 'code', inv_code, 'travel', p_region <> 'XI');
end $$;
grant execute on function public.submit_public_rsvp(text, text, text, text, uuid, text, text, text) to anon, authenticated;

/** Everything a verified email has RSVP'd, with the link to its edit page. */
create function public.my_rsvps(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_email text;
begin
  v_email := public.session_email(p_token);
  if v_email is null then raise exception 'not_verified'; end if;
  return jsonb_build_object('email', v_email, 'rsvps', coalesce((
    select jsonb_agg(jsonb_build_object(
        'reference', r.reference, 'name', r.name, 'position', r.position, 'chapter', r.local_org, 'status', r.status,
        'created_at', r.created_at, 'is_public', coalesce(i.is_public, true), 'group_name', i.group_name,
        'region', i.region, 'travel', coalesce(i.region <> 'XI', false),
        'invitation', case when i.status = 'active' then i.id end, 'code', case when i.status = 'active' then i.code end,
        'checked_in', exists (select 1 from tickets t where t.reservation_id = r.id and t.checked_in_at is not null))
      order by r.created_at desc)
    from reservations r left join invitations i on i.id = r.invitation_id
    where r.email = v_email and r.status in ('pending','approved')), '[]'::jsonb));
end $$;
grant execute on function public.my_rsvps(text) to anon, authenticated;

-- ---------- Changed functions ----------
create or replace function public.approve_reservation(p_id uuid, p_admin uuid) returns int
language plpgsql security definer set search_path = public as $$
declare r reservations; n int; v_region text; v_ch uuid;
begin
  select * into r from reservations where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status in ('declined','cancelled') then raise exception 'not_approvable'; end if;
  if r.status = 'pending' then
    update reservations set status = 'approved', reviewed_at = now(), reviewed_by = p_admin where id = p_id;
  end if;
  -- Sync the chapter to the tracker: link an existing chapter, or add it with the invitation's region.
  if r.chapter_id is null and public.chapter_key(r.local_org) <> '' then
    select region into v_region from invitations where id = r.invitation_id;
    select id into v_ch from chapters where public.chapter_key(name) = public.chapter_key(r.local_org);
    if v_ch is null then
      insert into chapters (name, region) values (r.local_org, coalesce(v_region, 'XI')) returning id into v_ch;
    end if;
    update reservations set chapter_id = v_ch, local_org = (select name from chapters where id = v_ch) where id = p_id;
  end if;
  insert into tickets (reservation_id, ticket_no, code)
  select p_id, g, replace(gen_random_uuid()::text,'-','')
  from generate_series(1, r.seats) g
  on conflict (reservation_id, ticket_no) do nothing;      -- idempotent
  select count(*) into n from tickets where reservation_id = p_id;
  return n;
end $$;

create or replace function public.admin_set_status(p_id uuid, p_status text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reservations; e event_settings; inv invitations; claimed int;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('declined','cancelled','pending') then raise exception 'invalid_status'; end if;
  select * into e from event_settings for update;
  select * into r from reservations where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_status = 'declined' and r.status <> 'pending' then raise exception 'invalid_transition'; end if;
  if p_status = 'cancelled' and r.status <> 'approved' then raise exception 'invalid_transition'; end if;
  if p_status = 'pending' then
    if r.status not in ('declined','cancelled') then raise exception 'invalid_transition'; end if;
    if r.invitation_id is not null then
      select * into inv from invitations where id = r.invitation_id for update;
      select count(*) into claimed from reservations where invitation_id = inv.id and status in ('pending','approved');
      if inv.status <> 'active' or claimed + 1 > inv.slots then raise exception 'over_capacity'; end if;
      if inv.is_public and public.capacity_used() + 1 > e.capacity then raise exception 'over_capacity'; end if;
    elsif public.capacity_used() + r.seats > e.capacity then
      raise exception 'over_capacity';
    end if;
  end if;
  update reservations set status = p_status, decline_reason = nullif(btrim(p_reason),''),
    reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
  if p_status = 'cancelled' then
    update tickets set status = 'revoked' where reservation_id = p_id;
  elsif p_status = 'pending' then
    update tickets set status = 'valid' where reservation_id = p_id;
  end if;
end $$;


create or replace function public.claim_invitation(
  p_id text, p_code text, p_name text, p_position text, p_chapter text, p_mobile text, p_email text, p_messenger text,
  p_chapter_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare inv invitations; claimed int; ref text; tries int := 0; ch_name text; lock_id uuid;
begin
  -- Chapter is fixed by the invitation when the admin set one.
  select i.chapter_id into lock_id from invitations i where i.id::text = p_id and i.code = p_code;
  if lock_id is not null then p_chapter_id := lock_id; p_chapter := ''; end if;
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
  if inv.is_public then raise exception 'public_invitation'; end if;   -- personal RSVPs: use the RSVP page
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


create or replace function public.get_invitation(p_id text, p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'group_name', i.group_name, 'category', i.category, 'slots', i.slots, 'status', i.status,
    'region', i.region, 'travel', i.region <> 'XI', 'is_public', i.is_public,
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
