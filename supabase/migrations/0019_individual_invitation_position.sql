alter table public.invitations
  add column position text check (char_length(position) <= 120);

drop function public.admin_save_individual_invitation(uuid, text, text, text, text, text, text);

create function public.admin_save_individual_invitation(
  p_id uuid, p_group text, p_category text, p_contact_name text, p_contact_email text,
  p_position text, p_region text, p_notes text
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
  p_position := nullif(btrim(coalesce(p_position, '')), '');
  p_contact_email := nullif(lower(btrim(coalesce(p_contact_email, ''))), '');
  if char_length(p_group) not between 2 and 160 then raise exception 'invalid_group'; end if;
  if char_length(p_position) > 120 then raise exception 'invalid_position'; end if;
  if p_contact_email is not null and
     (p_contact_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_contact_email) > 200) then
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
      (group_name, position, category, contact_name, contact_email, slots, notes, created_by, chapter_id, region, invitation_type)
    values
      (p_group, p_position, p_category, coalesce(nullif(btrim(p_contact_name), ''), p_group), p_contact_email,
       1, nullif(btrim(p_notes), ''), auth.uid(), null, p_region, 'individual')
    returning id into new_id;
  else
    update public.invitations
    set group_name = p_group, position = p_position, category = p_category,
        contact_name = coalesce(nullif(btrim(p_contact_name), ''), p_group),
        contact_email = p_contact_email, slots = 1, notes = nullif(btrim(p_notes), ''),
        chapter_id = null, region = p_region, invitation_type = 'individual'
    where id = p_id;
    update public.reservations set category = p_category where invitation_id = p_id;
    new_id := p_id;
  end if;
  return jsonb_build_object('id', new_id, 'chapter', null, 'chapter_created', false);
end $$;
grant execute on function public.admin_save_individual_invitation(uuid, text, text, text, text, text, text, text) to authenticated;
revoke all on function public.admin_save_individual_invitation(uuid, text, text, text, text, text, text, text) from public, anon;

create or replace function public.get_invitation_short(p_short_code text) returns jsonb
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
  v := v || jsonb_build_object('position', i.position);
  v := jsonb_set(v, '{stays}', coalesce((
    select jsonb_agg(x.item || jsonb_build_object('accommodation_type', s.accommodation_type))
    from jsonb_array_elements(coalesce(v->'stays', '[]'::jsonb)) x(item)
    join public.travel_stays s on s.id::text = x.item->>'id'
  ), '[]'::jsonb), true);
  return v;
end $$;
grant execute on function public.get_invitation_short(text) to anon, authenticated;
