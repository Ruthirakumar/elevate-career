-- Elevate · checks for migration 0007. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['mock_exams','mock_exam_questions','mock_attempts','mock_answers']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('mock_exams','mock_exam_questions','mock_attempts','mock_answers')

union all
select 'only approved/published questions can go into a mock',
  exists (select 1 from pg_trigger where tgname = 'mock_exam_questions_check')

union all
select 'browsers cannot write sittings or answers directly',
  not has_table_privilege('authenticated', 'public.mock_attempts', 'insert')
  and not has_table_privilege('authenticated', 'public.mock_answers', 'insert')
  and not has_table_privilege('authenticated', 'public.mock_answers', 'update')

union all
select 'clients cannot call the marking function directly',
  not has_function_privilege('authenticated', 'public.mark_mock_attempt(uuid)', 'execute')

union all
select 'signed-out visitors cannot start a mock', not has_function_privilege('anon', 'public.start_mock(uuid)', 'execute')

union all
select 'signed-out visitors cannot read mocks', not has_table_privilege('anon', 'public.mock_exams', 'select')

union all
select 'one open sitting per student per mock', exists (select 1 from pg_indexes where indexname = 'mock_attempts_one_open');
