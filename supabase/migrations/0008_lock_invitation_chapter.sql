-- Claim links: when the admin set a chapter on the invitation, attendees cannot change it.
-- Enforced in the database (claim and edit always use the invitation's chapter), not only in the form.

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

create or replace function public.edit_invitation_claim(
  p_id text, p_code text, p_reservation uuid, p_editor text,
  p_name text, p_position text, p_chapter text, p_mobile text, p_email text, p_messenger text,
  p_chapter_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv invitations; r reservations; person_changed boolean; changes jsonb := '{}'::jsonb;
  n_name text; n_email text; n_position text; n_chapter text; n_chapter_id uuid; n_mobile text; n_messenger text;
  lock_id uuid;
begin
  -- Chapter is fixed by the invitation when the admin set one.
  select i.chapter_id into lock_id from invitations i where i.id::text = p_id and i.code = p_code;
  if lock_id is not null then p_chapter_id := lock_id; p_chapter := ''; end if;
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

-- Changing an invitation's chapter moves everyone who claimed on it to that chapter.
create function public.invitations_sync_chapter() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.chapter_id is not null and new.chapter_id is distinct from old.chapter_id then
    update reservations set chapter_id = new.chapter_id, local_org = (select name from chapters where id = new.chapter_id)
    where invitation_id = new.id;
  end if;
  return new;
end $$;
create trigger invitations_sync_chapter after update of chapter_id on public.invitations
  for each row execute function public.invitations_sync_chapter();

-- Existing claims on invitations with a chapter now use that chapter.
update public.reservations r set chapter_id = i.chapter_id, local_org = c.name
from public.invitations i join public.chapters c on c.id = i.chapter_id
where r.invitation_id = i.id and r.chapter_id is distinct from i.chapter_id;
