drop function public.checkin_ticket(text);
create function public.checkin_ticket(p_code text)
returns table (
  result text,
  attendee text,
  attendee_position text,
  org text,
  grp text,
  seat_label text,
  checked_in_at timestamptz
)
language plpgsql security definer set search_path = public as $$
declare t tickets; r reservations; g text; updated_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  p_code := lower(btrim(coalesce(p_code,'')));
  select * into t from tickets where code = p_code;
  if not found then
    return query select 'invalid'::text, null::text, null::text, null::text, null::text, null::text, null::timestamptz; return;
  end if;
  select * into r from reservations where id = t.reservation_id;
  select group_name into g from invitations where id = r.invitation_id;
  if t.status = 'revoked' then
    return query select 'revoked'::text, r.name, r.position, r.local_org, g, t.seat_label, t.checked_in_at; return;
  end if;
  update tickets set checked_in_at = now(), checked_in_by = auth.uid()
   where id = t.id and tickets.checked_in_at is null returning id into updated_id;
  select * into t from tickets where id = t.id;
  return query select (case when updated_id is null then 'already_used' else 'admitted' end)::text,
    r.name, r.position, r.local_org, g, t.seat_label, t.checked_in_at;
end $$;
grant execute on function public.checkin_ticket(text) to authenticated;
