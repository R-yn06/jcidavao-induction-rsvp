-- Invitation links: admin allots N slots to a Local Organization / group, sends the link to a contact person,
-- and each attendee claims one slot through the link. Claims go to the normal review queue.

-- ---------- Invitations ----------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')),
  group_name text not null check (char_length(group_name) between 2 and 160),
  category text not null check (category in ('national_board','partners','sister_chapter','visiting_chapter','others')),
  contact_name text check (char_length(contact_name) <= 120),
  contact_email text check (char_length(contact_email) <= 200),
  slots int not null check (slots between 1 and 1000),
  status text not null default 'active' check (status in ('active','revoked')),
  notes text check (char_length(notes) <= 1000),
  emailed_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.invitations enable row level security;
create policy inv_admin_select on public.invitations for select to authenticated using (public.is_admin());
revoke all on public.invitations from anon;
revoke insert, update, delete on public.invitations from authenticated;

alter table public.reservations
  add column invitation_id uuid references public.invitations(id),
  add column category text check (category in ('national_board','partners','sister_chapter','visiting_chapter','others')),
  add column mobile text check (char_length(mobile) <= 30),
  add column messenger text check (char_length(messenger) <= 300);
create index reservations_invitation_idx on public.reservations (invitation_id);

-- ---------- Capacity ----------
-- Seats in use = public RSVPs (pending/approved) + for each active invitation, its full allotment
-- (or its claims if more), + for each revoked invitation, only the claims already made.
create function public.capacity_used() returns int
language sql stable security definer set search_path = public as $$
  select (
    coalesce((select sum(seats) from reservations where invitation_id is null and status in ('pending','approved')), 0)
    + coalesce((select sum(case when i.status = 'active' then greatest(i.slots, c.n) else c.n end)
        from invitations i
        cross join lateral (select count(*)::int as n from reservations r
                            where r.invitation_id = i.id and r.status in ('pending','approved')) c), 0)
  )::int;
$$;
revoke all on function public.capacity_used() from public, anon;
grant execute on function public.capacity_used() to authenticated;

create or replace function public.get_public_event() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', e.title, 'venue', e.venue, 'starts_at', e.starts_at,
    'rsvp_open', e.rsvp_open,
    'show_public_count', e.show_public_count,
    'seats_left', greatest(e.capacity - public.capacity_used(), 0),
    'capacity', case when e.show_public_count then e.capacity end,
    'full', (e.capacity - public.capacity_used()) <= 0)
  from event_settings e;
$$;

create or replace function public.submit_rsvp(p_name text, p_email text, p_org text, p_position text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e event_settings;
  ref text;
  tries int := 0;
begin
  p_name := btrim(coalesce(p_name,'')); p_email := lower(btrim(coalesce(p_email,'')));
  p_org := btrim(coalesce(p_org,'')); p_position := btrim(coalesce(p_position,''));
  if char_length(p_name) < 2 or char_length(p_name) > 120 then raise exception 'invalid_name'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email'; end if;
  if char_length(p_org) < 2 or char_length(p_org) > 160 then raise exception 'invalid_org'; end if;
  if char_length(p_position) < 2 or char_length(p_position) > 120 then raise exception 'invalid_position'; end if;

  select * into e from event_settings for update;          -- serializes all seat-taking writes
  if not e.rsvp_open then raise exception 'rsvp_closed'; end if;
  if public.capacity_used() + 1 > e.capacity then raise exception 'full'; end if;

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

-- Reopening a declined/cancelled RSVP needs room: inside its invitation, or in overall capacity for public RSVPs.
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

-- ---------- Admin: create / edit / revoke invitations ----------
create function public.admin_save_invitation(
  p_id uuid, p_group text, p_category text, p_contact_name text, p_contact_email text, p_slots int, p_notes text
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
    insert into invitations (group_name, category, contact_name, contact_email, slots, notes, created_by)
    values (p_group, p_category, nullif(btrim(p_contact_name),''), p_contact_email, p_slots, nullif(btrim(p_notes),''), auth.uid())
    returning id into new_id;
    return new_id;
  end if;
  update invitations set group_name = p_group, category = p_category, contact_name = nullif(btrim(p_contact_name),''),
    contact_email = p_contact_email, slots = p_slots, notes = nullif(btrim(p_notes),'') where id = p_id;
  -- keep existing claims' category in sync
  update reservations set category = p_category where invitation_id = p_id;
  return p_id;
end $$;
grant execute on function public.admin_save_invitation(uuid, text, text, text, text, int, text) to authenticated;

create function public.admin_set_invitation_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare e event_settings; inv invitations; claimed int;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('active','revoked') then raise exception 'invalid_status'; end if;
  select * into e from event_settings for update;
  select * into inv from invitations where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_status = 'active' and inv.status = 'revoked' then
    select count(*) into claimed from reservations where invitation_id = p_id and status in ('pending','approved');
    if public.capacity_used() - claimed + greatest(inv.slots, claimed) > e.capacity then raise exception 'over_capacity'; end if;
  end if;
  update invitations set status = p_status where id = p_id;
end $$;
grant execute on function public.admin_set_invitation_status(uuid, text) to authenticated;

-- Makes the old link stop working (e.g. if it was shared too widely).
create function public.admin_regenerate_invitation_code(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update invitations set code = replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')
  where id = p_id;
end $$;
grant execute on function public.admin_regenerate_invitation_code(uuid) to authenticated;

-- ---------- Public: open an invitation link ----------
-- Returns null unless both the id and the secret code match. Claimants are shown by name and email only.
create function public.get_invitation(p_id text, p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'group_name', i.group_name, 'category', i.category, 'slots', i.slots, 'status', i.status,
    'claimed', (select count(*) from reservations r where r.invitation_id = i.id and r.status in ('pending','approved')),
    'event', (select jsonb_build_object('title', title, 'venue', venue, 'starts_at', starts_at) from event_settings),
    'claimants', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'email', r.email) order by r.created_at)
                            from reservations r where r.invitation_id = i.id and r.status in ('pending','approved')), '[]'::jsonb))
  from invitations i
  where i.id::text = p_id and i.code = p_code;
$$;
grant execute on function public.get_invitation(text, text) to anon, authenticated;

-- ---------- Public: claim one slot ----------
create function public.claim_invitation(
  p_id text, p_code text, p_name text, p_position text, p_chapter text, p_mobile text, p_email text, p_messenger text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare inv invitations; claimed int; ref text; tries int := 0;
begin
  p_name := btrim(coalesce(p_name,'')); p_position := btrim(coalesce(p_position,''));
  p_chapter := btrim(coalesce(p_chapter,'')); p_mobile := btrim(coalesce(p_mobile,''));
  p_email := lower(btrim(coalesce(p_email,''))); p_messenger := nullif(btrim(coalesce(p_messenger,'')),'');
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
      insert into reservations (reference, name, email, local_org, position, seats, invitation_id, category, mobile, messenger)
      values (ref, p_name, p_email, p_chapter, p_position, 1, inv.id, inv.category, p_mobile, p_messenger);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref);
end $$;
grant execute on function public.claim_invitation(text, text, text, text, text, text, text, text) to anon, authenticated;

-- ---------- Check-in: also return the invitation group ----------
drop function public.checkin_ticket(text);
create function public.checkin_ticket(p_code text)
returns table (result text, attendee text, org text, grp text, seat_label text, checked_in_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare t tickets; r reservations; g text; updated_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  p_code := lower(btrim(coalesce(p_code,'')));
  select * into t from tickets where code = p_code;
  if not found then
    return query select 'invalid'::text, null::text, null::text, null::text, null::text, null::timestamptz; return;
  end if;
  select * into r from reservations where id = t.reservation_id;
  select group_name into g from invitations where id = r.invitation_id;
  if t.status = 'revoked' then
    return query select 'revoked'::text, r.name, r.local_org, g, t.seat_label, t.checked_in_at; return;
  end if;
  update tickets set checked_in_at = now(), checked_in_by = auth.uid()
   where id = t.id and tickets.checked_in_at is null returning id into updated_id;
  select * into t from tickets where id = t.id;
  return query select (case when updated_id is null then 'already_used' else 'admitted' end)::text,
    r.name, r.local_org, g, t.seat_label, t.checked_in_at;
end $$;
grant execute on function public.checkin_ticket(text) to authenticated;
