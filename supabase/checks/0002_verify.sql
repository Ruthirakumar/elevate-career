-- Elevate · checks for migration 0002. Read-only: changes nothing.
-- Every row should show ok = true.

select 'role-change trigger installed' as check, exists (
  select 1 from pg_trigger where tgname = 'on_auth_user_role_changed' and not tgisinternal) as ok

union all
select 'role-change function is private',
  not has_function_privilege('authenticated', 'public.handle_user_role_change()', 'execute')

union all
-- Any student created before this fix would show up here as a parent with a
-- .invalid email. Expect true (none).
select 'no mis-created child accounts', not exists (
  select 1 from auth.users u join public.profiles p on p.id = u.id
  where u.email like '%@students.elevate.invalid' and p.role <> 'student');
