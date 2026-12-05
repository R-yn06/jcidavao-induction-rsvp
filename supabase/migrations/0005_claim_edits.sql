-- Anyone holding an invitation link can edit or cancel a claim on that invitation.
-- Every claim / edit / cancel is recorded with the name of the person who did it.

create table public.reservation_history (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  invitation_id uuid references public.invitations(id) on delete cascade,
  action text not null check (action in ('claimed','edited','cancelled')),
  actor_name text not null check (char_length(actor_name) between 1 and 120),
  attendee_name text,                           -- attendee's name at the time (after an edit: the new name)
  changes jsonb not null default '{}'::jsonb,   -- {"field": {"from": .., "to": ..}}
  created_at timestamptz not null default now()
);
create index reservation_history_inv_idx on public.reservation_history (invitation_id, created_at);
create index reservation_history_res_idx on public.reservation_history (reservation_id, created_at);

alter table public.reservation_history enable row level security;
create policy hist_admin_select on public.reservation_history for select to authenticated using (public.is_admin());
revoke all on public.reservation_history from anon;
revoke insert, update, delete on public.reservation_history from authenticated;
grant select on public.reservation_history to authenticated;
grant select, insert, update, delete on public.reservation_history to service_role;

-- Log every new invitation claim (the attendee is the actor).
create function public.log_invitation_claim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invitation_id is not null then
    insert into reservation_history (reservation_id, invitation_id, action, actor_name, attendee_name, created_at)
    values (new.id, new.invitation_id, 'claimed', new.name, new.name, new.created_at);
  end if;
  return new;
end $$;
create trigger reservations_log_claim after insert on public.reservations
  for each row execute function public.log_invitation_claim();

-- Backfill claims made before this migration.
insert into public.reservation_history (reservation_id, invitation_id, action, actor_name, attendee_name, created_at)
select id, invitation_id, 'claimed', name, name, created_at from public.reservations where invitation_id is not null;

-- ---------- Public: invitation view now includes claim ids and history ----------
-- Link holders still see only name and email of each claimant. History shows old -> new values
-- for name and email only; other changed fields are listed by name without values.
create or replace function public.get_invitation(p_id text, p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'group_name', i.group_name, 'category', i.category, 'slots', i.slots, 'status', i.status,
    'claimed', (select count(*) from reservations r where r.invitation_id = i.id and r.status in ('pending','approved')),
    'event', (select jsonb_build_object('title', title, 'venue', venue, 'starts_at', starts_at) from event_settings),
    'claimants', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', r.id, 'name', r.name, 'email', r.email,
          'checked_in', exists (select 1 from tickets t where t.reservation_id = r.id and t.checked_in_at is not null),
          'last_edit', (select jsonb_build_object('by', h.actor_name, 'at', h.created_at)
                        from reservation_history h where h.reservation_id = r.id and h.action = 'edited'
                        order by h.created_at desc limit 1))
        order by r.created_at)
      from reservations r where r.invitation_id = i.id and r.status in ('pending','approved')), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
          'action', h.action, 'by', h.actor_name, 'at', h.created_at, 'attendee', h.attendee_name,
          'fields', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(h.changes) k),
          'name', h.changes -> 'name', 'email', h.changes -> 'email', 'reason', h.changes -> 'reason' ->> 'to')
        order by h.created_at desc)
      from reservation_history h
      where h.invitation_id = i.id), '[]'::jsonb))
  from invitations i
  where i.id::text = p_id and i.code = p_code;
$$;

-- ---------- Public: edit a claim through the link ----------
-- Blank position / chapter / mobile / messenger keep the current value (link holders cannot see them).
-- Changing name or email means a different person: the old QR ticket is deleted and the claim
-- goes back to pending for admin approval. Checked-in claims cannot be edited.
create function public.edit_invitation_claim(
  p_id text, p_code text, p_reservation uuid, p_editor text,
  p_name text, p_position text, p_chapter text, p_mobile text, p_email text, p_messenger text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv invitations; r reservations; person_changed boolean; changes jsonb := '{}'::jsonb;
  n_name text; n_email text; n_position text; n_chapter text; n_mobile text; n_messenger text;
begin
  p_editor := btrim(coalesce(p_editor,''));
  if char_length(p_editor) < 2 or char_length(p_editor) > 120 then raise exception 'invalid_editor'; end if;

  perform 1 from event_settings for update;                 -- same lock order as other seat writes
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
  n_chapter := nullif(btrim(coalesce(p_chapter,'')),'');
  n_mobile := nullif(btrim(coalesce(p_mobile,'')),'');
  n_messenger := nullif(btrim(coalesce(p_messenger,'')),'');
  if person_changed then
    -- A new person must supply their own details.
    if n_position is null then raise exception 'invalid_position'; end if;
    if n_chapter is null then raise exception 'invalid_chapter'; end if;
    if n_mobile is null then raise exception 'invalid_mobile'; end if;
  else
    n_position := coalesce(n_position, r.position);
    n_chapter := coalesce(n_chapter, r.local_org);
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
  if changes = '{}'::jsonb then return jsonb_build_object('changed', false, 'needs_review', false); end if;

  update reservations set name = n_name, email = n_email, position = n_position, local_org = n_chapter,
    mobile = n_mobile, messenger = n_messenger
  where id = r.id;

  if person_changed then
    delete from tickets where reservation_id = r.id;         -- old QR stops working
    update reservations set status = 'pending', email_sent_at = null, email_error = null,
      reviewed_at = null, reviewed_by = null
    where id = r.id;
  end if;

  insert into reservation_history (reservation_id, invitation_id, action, actor_name, attendee_name, changes)
  values (r.id, inv.id, 'edited', p_editor, n_name, changes);
  return jsonb_build_object('changed', true, 'needs_review', person_changed and r.status = 'approved');
end $$;
grant execute on function public.edit_invitation_claim(text, text, uuid, text, text, text, text, text, text, text) to anon, authenticated;

-- ---------- Public: cancel a claim through the link (frees the slot) ----------
create function public.cancel_invitation_claim(p_id text, p_code text, p_reservation uuid, p_editor text, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare inv invitations; r reservations; reason text;
begin
  p_editor := btrim(coalesce(p_editor,''));
  if char_length(p_editor) < 2 or char_length(p_editor) > 120 then raise exception 'invalid_editor'; end if;
  reason := nullif(left(btrim(coalesce(p_reason,'')), 300), '');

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

  update reservations set status = 'cancelled',
    decline_reason = 'Cancelled via invitation link by ' || p_editor || coalesce(': ' || reason, '')
  where id = r.id;
  update tickets set status = 'revoked' where reservation_id = r.id;
  insert into reservation_history (reservation_id, invitation_id, action, actor_name, attendee_name, changes)
  values (r.id, inv.id, 'cancelled', p_editor, r.name,
          case when reason is null then '{}'::jsonb else jsonb_build_object('reason', jsonb_build_object('to', reason)) end);
end $$;
grant execute on function public.cancel_invitation_claim(text, text, uuid, text, text) to anon, authenticated;
