-- Elevate · checks for migration 0004. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['questions','answer_options','question_tags','question_reviews','question_inventory']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('questions','answer_options','question_tags','question_reviews')

union all
select 'pg_trgm installed', exists (select 1 from pg_extension where extname = 'pg_trgm')

union all
select 'lifecycle has 7 statuses', (select count(*) from unnest(enum_range(null::public.question_status))) = 7

union all
select 'lifecycle: draft cannot jump to published', not public.question_transition_allowed('draft', 'published')

union all
select 'lifecycle: approved can be published', public.question_transition_allowed('approved', 'published')

union all
select 'readiness check runs at commit', exists (
  select 1 from pg_trigger where tgname = 'answer_options_ready' and tgdeferrable and tginitdeferred)

union all
select 'inventory view respects the caller''s RLS',
  exists (select 1 from pg_class where relname = 'question_inventory' and 'security_invoker=true' = any (reloptions))

union all
select 'signed-out visitors cannot read questions', not has_table_privilege('anon', 'public.questions', 'select')

union all
select 'signed-out visitors cannot call save_question', not has_function_privilege('anon', 'public.save_question(jsonb)', 'execute')

union all
select 'clients cannot call question_problems', not has_function_privilege('authenticated', 'public.question_problems(uuid)', 'execute')

union all
select 'review history is append-only', not has_table_privilege('authenticated', 'public.question_reviews', 'update')
  and not has_table_privilege('authenticated', 'public.question_reviews', 'delete');
