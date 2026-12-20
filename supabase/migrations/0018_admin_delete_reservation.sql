create function public.admin_delete_reservation(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare reservation_status text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;

  select status into reservation_status
    from public.reservations
   where id = p_id
   for update;
  if not found then raise exception 'not_found'; end if;
  if reservation_status not in ('declined','cancelled') then
    raise exception 'reservation_not_deletable';
  end if;

  delete from public.reservations where id = p_id;
end $$;

revoke all on function public.admin_delete_reservation(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_reservation(uuid) to authenticated;
