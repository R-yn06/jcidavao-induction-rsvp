-- One chapter list, no duplicates, kept in sync with invitations and attendees.
--  * Chapter names are tidied (spaces collapsed, "JCI " prefix added) and unique ignoring case and the "JCI" prefix,
--    so "Cebu", "jci  cebu" and "JCI Cebu" are the same chapter.
--  * Creating or editing an invitation with a chapter name links the existing chapter, or adds it to the tracker.
--  * Attendees whose typed chapter matches a tracked chapter are linked to it.
--  * Renaming a chapter or changing its region updates linked invitations and attendees.

create function public.chapter_key(n text) returns text
language sql immutable as $$
  select regexp_replace(lower(regexp_replace(btrim(coalesce(n, '')), '\s+', ' ', 'g')), '^jci( |$)', '')
$$;

/** Tidy display name: spaces collapsed, "JCI " prefix, and Title Case when typed all lowercase
    (small words like "de", "del", "la" stay lowercase: "cagayan de oro" -> "JCI Cagayan de Oro"). */
create function public.chapter_display(n text) returns text
language plpgsql immutable as $$
declare x text; rest text; words text[]; i int;
begin
  x := regexp_replace(btrim(coalesce(n, '')), '\s+', ' ', 'g');
  if x = '' then return ''; end if;
  rest := btrim(regexp_replace(x, '^jci( |$)', '', 'i'));
  if rest = '' then return 'JCI'; end if;
  if rest = lower(rest) then
    words := string_to_array(rest, ' ');
    for i in 1 .. array_length(words, 1) loop
      if i = 1 or not (words[i] = any (array['de','del','dela','la','las','los','ng','of','and','the','sa'])) then
        words[i] := upper(left(words[i], 1)) || substr(words[i], 2);
      end if;
    end loop;
    rest := array_to_string(words, ' ');
  end if;
  return 'JCI ' || rest;
end $$;

-- ---------- Merge existing duplicates, then enforce uniqueness ----------
drop index public.chapters_name_key;

with m as (select id, first_value(id) over (partition by public.chapter_key(name) order by (name = lower(name)), created_at, id) as keep from public.chapters)
update public.invitations i set chapter_id = m.keep from m where i.chapter_id = m.id and m.id <> m.keep;
with m as (select id, first_value(id) over (partition by public.chapter_key(name) order by (name = lower(name)), created_at, id) as keep from public.chapters)
update public.reservations r set chapter_id = m.keep from m where r.chapter_id = m.id and m.id <> m.keep;
with m as (select id, first_value(id) over (partition by public.chapter_key(name) order by (name = lower(name)), created_at, id) as keep from public.chapters)
delete from public.chapters c using m where c.id = m.id and m.id <> m.keep;

update public.chapters set name = public.chapter_display(name);
create unique index chapters_name_key on public.chapters (public.chapter_key(name));
alter table public.chapters add constraint chapters_name_real check (public.chapter_key(name) <> '');

create function public.chapters_normalize() returns trigger
language plpgsql as $$
begin
  new.name := public.chapter_display(new.name);
  new.city := nullif(btrim(coalesce(new.city, '')), '');
  return new;
end $$;
create trigger chapters_normalize before insert or update of name, city on public.chapters
  for each row execute function public.chapters_normalize();

-- Rename / region change flows to everything linked to the chapter.
create function public.chapters_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update reservations set local_org = new.name where chapter_id = new.id;
    update invitations set group_name = new.name where chapter_id = new.id and public.chapter_key(group_name) = public.chapter_key(old.name);
  end if;
  if new.region is distinct from old.region then
    update invitations set region = new.region where chapter_id = new.id;
  end if;
  return new;
end $$;
create trigger chapters_sync after update of name, region on public.chapters
  for each row execute function public.chapters_sync();

-- ---------- Attendees: a typed chapter that matches the tracker is linked to it ----------
create function public.reservations_link_chapter() returns trigger
language plpgsql security definer set search_path = public as $$
declare c chapters;
begin
  if new.chapter_id is null and new.local_org is not null then
    select * into c from chapters where public.chapter_key(name) = public.chapter_key(new.local_org) limit 1;
    if found then new.chapter_id := c.id; new.local_org := c.name; end if;
  end if;
  return new;
end $$;
create trigger reservations_link_chapter before insert or update of local_org, chapter_id on public.reservations
  for each row execute function public.reservations_link_chapter();

-- ---------- Backfill: put existing invitation chapters into the tracker and link them ----------
update public.invitations i set chapter_id = c.id
from public.chapters c
where i.chapter_id is null and public.chapter_key(i.group_name) = public.chapter_key(c.name);

insert into public.chapters (name, region)
select distinct on (public.chapter_key(i.group_name)) i.group_name, i.region
from public.invitations i
where i.chapter_id is null and i.category in ('sister_chapter', 'visiting_chapter') and char_length(btrim(i.group_name)) >= 2
order by public.chapter_key(i.group_name), i.created_at
on conflict do nothing;

update public.invitations i set chapter_id = c.id
from public.chapters c
where i.chapter_id is null and public.chapter_key(i.group_name) = public.chapter_key(c.name);

update public.reservations set local_org = local_org where chapter_id is null;   -- fires the link trigger

-- ---------- Admin: save an invitation by chapter name (pick existing or type a new one) ----------
drop function public.admin_save_invitation(uuid, text, text, text, text, int, text, uuid, text);
create function public.admin_save_invitation(
  p_id uuid, p_group text, p_category text, p_contact_name text, p_contact_email text, p_slots int, p_notes text,
  p_chapter_name text default null, p_region text default 'XI'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e event_settings; inv invitations; claimed int := 0; current_share int := 0; available int; new_id uuid;
  ch chapters; ch_id uuid; ch_created boolean := false; v_chapter text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_region is null or not (p_region = any (public.region_codes())) then raise exception 'invalid_region'; end if;

  -- Resolve the chapter: existing (ignoring case, spacing and the "JCI" prefix) or new.
  v_chapter := public.chapter_display(p_chapter_name);
  if v_chapter <> '' then
    if char_length(v_chapter) not between 2 and 120 or public.chapter_key(v_chapter) = '' then raise exception 'invalid_chapter'; end if;
    select * into ch from chapters where public.chapter_key(name) = public.chapter_key(v_chapter);
    if found then
      ch_id := ch.id;
      if ch.region <> p_region then update chapters set region = p_region where id = ch.id; end if;
    else
      insert into chapters (name, region) values (v_chapter, p_region) returning id into ch_id;
      ch_created := true;
    end if;
    select * into ch from chapters where id = ch_id;
  end if;

  p_group := coalesce(nullif(btrim(coalesce(p_group, '')), ''), ch.name, '');
  p_contact_email := nullif(lower(btrim(coalesce(p_contact_email, ''))), '');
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
    insert into invitations (group_name, category, contact_name, contact_email, slots, notes, created_by, chapter_id, region)
    values (p_group, p_category, nullif(btrim(p_contact_name), ''), p_contact_email, p_slots, nullif(btrim(p_notes), ''), auth.uid(), ch_id, p_region)
    returning id into new_id;
  else
    update invitations set group_name = p_group, category = p_category, contact_name = nullif(btrim(p_contact_name), ''),
      contact_email = p_contact_email, slots = p_slots, notes = nullif(btrim(p_notes), ''), chapter_id = ch_id, region = p_region
    where id = p_id;
    update reservations set category = p_category where invitation_id = p_id;
    new_id := p_id;
  end if;
  return jsonb_build_object('id', new_id, 'chapter', ch.name, 'chapter_created', ch_created);
end $$;
grant execute on function public.admin_save_invitation(uuid, text, text, text, text, int, text, text, text) to authenticated;
