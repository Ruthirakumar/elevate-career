-- Elevate · checks for migration 0009. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: rate_limits' as check, to_regclass('public.rate_limits') is not null as ok

union all
select 'RLS enabled: rate_limits', (select relrowsecurity from pg_class where oid = 'public.rate_limits'::regclass)

union all
select 'browsers cannot read rate limits',
  not has_table_privilege('anon', 'public.rate_limits', 'select')
  and not has_table_privilege('authenticated', 'public.rate_limits', 'select')

union all
select 'only the server can use the limiter',
  not has_function_privilege('anon', 'public.rate_limit(text, integer, integer, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.rate_limit(text, integer, integer, boolean)', 'execute')
  and has_function_privilege('service_role', 'public.rate_limit(text, integer, integer, boolean)', 'execute')

union all
select 'only the server can reset limits',
  not has_function_privilege('authenticated', 'public.rate_limit_reset(text)', 'execute');
