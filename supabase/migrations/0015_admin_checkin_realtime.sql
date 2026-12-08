-- Check-in attendee details are shared only through this private admin channel.
-- Private Realtime channels enforce these policies on realtime.messages.
create policy "Admins can receive check-in welcome broadcasts"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() = 'admin-checkin-welcome'
    and extension = 'broadcast'
    and public.is_admin()
  );

create policy "Admins can send check-in welcome broadcasts"
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.topic() = 'admin-checkin-welcome'
    and extension = 'broadcast'
    and public.is_admin()
  );
