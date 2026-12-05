-- JCI Davao Induction and Senate Investiture 2027: RSVP schema.
-- Run in Supabase SQL editor (or `supabase db push`).

-- ---------- Admins ----------
-- Create the login in Supabase > Authentication > Users, then add the user id here (see README).
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Event (single row) ----------
create table public.event_settings (
  id boolean primary key default true check (id),           -- enforces a single row
  title text not null default 'JCI Davao Induction and Senate Investiture 2027',
  venue text,
  starts_at timestamptz,
  capacity int not null default 250 check (capacity >= 0),
  max_seats_per_rsvp int not null default 10 check (max_seats_per_rsvp between 1 and 50),
  rsvp_open boolean not null default true,
  show_public_count boolean not null default true,           -- show "seats left" on the public page
  created_at timestamptz not null default now()
);
insert into public.event_settings default values;

-- ---------- Reservations ----------
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 200),
  local_org text not null check (char_length(local_org) between 2 and 160),
  position text not null check (char_length(position) between 2 and 120),
  seats int not null check (seats between 1 and 50),
  status text not null default 'pending' check (status in ('pending','approved','declined','cancelled')),
  decline_reason text,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  email_sent_at timestamptz,
  email_error text,
  created_at timestamptz not null default now()
);
create index reservations_status_idx on public.reservations (status, created_at desc);

-- One ticket (one QR code) per reserved seat, created only on approval.
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  ticket_no int not null,
  code text not null unique,
  seat_label text,                                           -- optional seat assignment
  status text not null default 'valid' check (status in ('valid','revoked')),
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (reservation_id, ticket_no)
);

-- ---------- RLS ----------
alter table public.admins enable row level security;
alter table public.event_settings enable row level security;
alter table public.reservations enable row level security;
alter table public.tickets enable row level security;

create policy admins_self on public.admins for select to authenticated using (user_id = auth.uid());
create policy event_admin_select on public.event_settings for select to authenticated using (public.is_admin());
create policy event_admin_update on public.event_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy res_admin_select on public.reservations for select to authenticated using (public.is_admin());
create policy tix_admin_select on public.tickets for select to authenticated using (public.is_admin());
create policy tix_admin_update on public.tickets for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Column-level limit: admins may only edit seat assignment and check-in fields on tickets.
revoke update on public.tickets from authenticated;
grant update (seat_label, checked_in_at, checked_in_by) on public.tickets to authenticated;
revoke update on public.event_settings from authenticated;
grant update (title, venue, starts_at, capacity, max_seats_per_rsvp, rsvp_open, show_public_count) on public.event_settings to authenticated;

-- ---------- Public: event info ----------
create function public.get_public_event() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', e.title, 'venue', e.venue, 'starts_at', e.starts_at,
    'rsvp_open', e.rsvp_open, 'max_seats_per_rsvp', e.max_seats_per_rsvp,
    'show_public_count', e.show_public_count,
    'seats_left', greatest(e.capacity - r.reserved, 0),
    'capacity', case when e.show_public_count then e.capacity end,
    'full', (e.capacity - r.reserved) <= 0)
  from event_settings e
  cross join lateral (select coalesce(sum(seats),0)::int as reserved from reservations where status in ('pending','approved')) r;
$$;
grant execute on function public.get_public_event() to anon, authenticated;

-- ---------- Public: submit an RSVP ----------
create function public.submit_rsvp(p_name text, p_email text, p_org text, p_position text, p_seats int)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e event_settings;
  reserved int;
  ref text;
  rid uuid;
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
  if p_seats is null or p_seats < 1 or p_seats > e.max_seats_per_rsvp then raise exception 'invalid_seats'; end if;
  select coalesce(sum(seats),0) into reserved from reservations where status in ('pending','approved');
  if reserved + p_seats > e.capacity then raise exception 'not_enough_seats:%', greatest(e.capacity - reserved, 0); end if;

  loop
    ref := 'IND-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
    begin
      insert into reservations (reference, name, email, local_org, position, seats)
      values (ref, p_name, p_email, p_org, p_position, p_seats) returning id into rid;
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('reference', ref, 'seats', p_seats);
end $$;
grant execute on function public.submit_rsvp(text,text,text,text,int) to anon, authenticated;

-- ---------- Server only: approve (called by the Vercel function, then the email is sent) ----------
create function public.approve_reservation(p_id uuid, p_admin uuid) returns int
language plpgsql security definer set search_path = public as $$
declare r reservations; n int;
begin
  select * into r from reservations where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status in ('declined','cancelled') then raise exception 'not_approvable'; end if;
  if r.status = 'pending' then
    update reservations set status = 'approved', reviewed_at = now(), reviewed_by = p_admin where id = p_id;
  end if;
  insert into tickets (reservation_id, ticket_no, code)
  select p_id, g, replace(gen_random_uuid()::text,'-','')
  from generate_series(1, r.seats) g
  on conflict (reservation_id, ticket_no) do nothing;      -- idempotent
  select count(*) into n from tickets where reservation_id = p_id;
  return n;
end $$;
revoke all on function public.approve_reservation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.approve_reservation(uuid, uuid) to service_role;

-- ---------- Admin: decline / cancel / reopen ----------
create function public.admin_set_status(p_id uuid, p_status text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reservations; e event_settings; reserved int;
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
    select coalesce(sum(seats),0) into reserved from reservations where status in ('pending','approved');
    if reserved + r.seats > e.capacity then raise exception 'over_capacity'; end if;
  end if;
  update reservations set status = p_status, decline_reason = nullif(btrim(p_reason),''),
    reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
  if p_status = 'cancelled' then
    update tickets set status = 'revoked' where reservation_id = p_id;
  elsif p_status = 'pending' then
    update tickets set status = 'valid' where reservation_id = p_id;
  end if;
end $$;
grant execute on function public.admin_set_status(uuid, text, text) to authenticated;

-- ---------- Admin: check in a scanned code ----------
create function public.checkin_ticket(p_code text)
returns table (result text, attendee text, org text, seat_label text, ticket_no int, ticket_total int, checked_in_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare t tickets; r reservations; updated_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  p_code := lower(btrim(coalesce(p_code,'')));
  select * into t from tickets where code = p_code;
  if not found then
    return query select 'invalid'::text, null::text, null::text, null::text, null::int, null::int, null::timestamptz; return;
  end if;
  select * into r from reservations where id = t.reservation_id;
  if t.status = 'revoked' then
    return query select 'revoked'::text, r.name, r.local_org, t.seat_label, t.ticket_no, r.seats, t.checked_in_at; return;
  end if;
  update tickets set checked_in_at = now(), checked_in_by = auth.uid()
   where id = t.id and tickets.checked_in_at is null returning id into updated_id;
  if updated_id is null then
    select * into t from tickets where id = t.id;
    return query select 'already_used'::text, r.name, r.local_org, t.seat_label, t.ticket_no, r.seats, t.checked_in_at; return;
  end if;
  select * into t from tickets where id = t.id;
  return query select 'admitted'::text, r.name, r.local_org, t.seat_label, t.ticket_no, r.seats, t.checked_in_at;
end $$;
grant execute on function public.checkin_ticket(text) to authenticated;

-- Lock down defaults: anon/authenticated reach data only through the functions above.
revoke all on public.reservations, public.tickets, public.event_settings, public.admins from anon;
