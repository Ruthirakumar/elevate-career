-- Elevate · checks for migration 0001. Read-only: changes nothing.
-- Paste into Supabase → SQL Editor and run after 0001_identity_and_roles.sql.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['profiles','parent_profiles','student_profiles','parent_students','audit_logs']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('profiles','parent_profiles','student_profiles','parent_students','audit_logs')

union all
select 'sign-up trigger installed', exists (
  select 1 from pg_trigger where tgname = 'on_auth_user_created' and not tgisinternal)

union all
select 'anon cannot read profiles', not has_table_privilege('anon', 'public.profiles', 'select')

union all
select 'browser cannot change role', not has_column_privilege('authenticated', 'public.profiles', 'role', 'update')

union all
select 'browser cannot insert profiles', not has_table_privilege('authenticated', 'public.profiles', 'insert')

union all
select 'browser cannot write audit log', not has_table_privilege('authenticated', 'public.audit_logs', 'insert');
