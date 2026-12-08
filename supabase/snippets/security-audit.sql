-- Security audit. Run in Supabase > SQL Editor. Every query should return NO ROWS except where noted.

-- 1) Tables without Row Level Security (expect none)
select c.relname as table_without_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 2) Tables signed-out visitors (anon) can touch directly (expect none)
select table_name, string_agg(privilege_type, ', ') as anon_privileges
from information_schema.role_table_grants
where grantee = 'anon' and table_schema = 'public'
group by table_name;

-- 3) Functions signed-out visitors can call (expect ONLY the public ones listed below)
--    Public by design: cancel_invitation_claim(_short), claim_invitation(_short_with_travel),
--    claim_invitation_with_travel, delete_invitation_flight(_short), delete_invitation_stay(_short),
--    edit_invitation_claim(_short), end_email_session, get_invitation, get_invitation_short,
--    get_public_event, is_admin, my_rsvps, public_chapters, save_invitation_flight(_short),
--    save_invitation_stay(_typed, _short), submit_public_rsvp, verify_email_code,
--    and the pure helpers chapter_display, chapter_key, jsonb_added, jsonb_diff, region_codes, sha256_hex.
select p.proname as anon_can_call, p.prosecdef as runs_with_owner_rights
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
  and has_function_privilege('anon', p.oid, 'EXECUTE')
  and p.proname not in ('cancel_invitation_claim','cancel_invitation_claim_short','claim_invitation','claim_invitation_with_travel',
    'claim_invitation_short_with_travel','delete_invitation_flight','delete_invitation_flight_short','delete_invitation_stay',
    'delete_invitation_stay_short','edit_invitation_claim','edit_invitation_claim_short','end_email_session',
    'get_invitation','get_invitation_short','get_public_event','is_admin','my_rsvps','public_chapters',
    'save_invitation_flight','save_invitation_flight_short','save_invitation_stay','save_invitation_stay_short',
    'save_invitation_stay_typed','submit_public_rsvp','verify_email_code',
    'chapter_display','chapter_key','jsonb_added','jsonb_diff','region_codes','sha256_hex');

-- 4) Who is an admin (expect only your organizers)
select u.email, a.created_at from public.admins a join auth.users u on u.id = a.user_id order by u.email;

-- 5) Accounts that are NOT admins (should be empty if sign-ups are disabled)
select u.email, u.created_at from auth.users u where not exists (select 1 from public.admins a where a.user_id = u.id);
