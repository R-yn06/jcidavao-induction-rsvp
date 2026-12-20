-- Declining or cancelling a reservation revokes its tickets. Reopening it
-- removes old ticket codes so approval creates fresh QR codes.
update public.tickets t
   set status = 'revoked'
  from public.reservations r
 where r.id = t.reservation_id
   and r.status in ('declined','cancelled')
   and t.status <> 'revoked';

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

  update reservations
     set status = p_status,
         decline_reason = nullif(btrim(p_reason),''),
         reviewed_at = now(),
         reviewed_by = auth.uid(),
         email_sent_at = case when p_status = 'pending' then null else email_sent_at end,
         email_error = case when p_status = 'pending' then null else email_error end
   where id = p_id;

  if p_status in ('declined','cancelled') then
    update tickets set status = 'revoked' where reservation_id = p_id;
  elsif p_status = 'pending' then
    delete from tickets where reservation_id = p_id;
  end if;
end $$;
