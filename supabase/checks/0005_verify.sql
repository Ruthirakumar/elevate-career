-- Elevate · checks for migration 0005. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['ai_settings','generation_jobs','ai_usage_logs']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('ai_settings','generation_jobs','ai_usage_logs')

union all
select 'settings row exists', (select count(*) from public.ai_settings) = 1

union all
select 'settings has a model and prices',
  (select model <> '' and input_usd_per_mtok > 0 and output_usd_per_mtok > 0 from public.ai_settings)

union all
select 'questions link to their generation job',
  exists (select 1 from pg_constraint where conname = 'questions_generation_job_fk')

union all
select 'lessons link to their generation job', exists (
  select 1 from information_schema.columns
  where table_schema = 'public' and table_name = 'lessons' and column_name = 'generation_job_id')

union all
select 'signed-out visitors cannot read jobs', not has_table_privilege('anon', 'public.generation_jobs', 'select')

union all
select 'signed-out visitors cannot read settings', not has_table_privilege('anon', 'public.ai_settings', 'select')

union all
select 'browsers cannot write usage logs', not has_table_privilege('authenticated', 'public.ai_usage_logs', 'insert')

union all
select 'browsers cannot delete jobs', not has_table_privilege('authenticated', 'public.generation_jobs', 'delete')

union all
select 'browsers cannot call ai_spend_this_month',
  not has_function_privilege('authenticated', 'public.ai_spend_this_month()', 'execute')

union all
select 'signed-out visitors cannot claim jobs',
  not has_function_privilege('anon', 'public.claim_generation_job(uuid, integer)', 'execute');
