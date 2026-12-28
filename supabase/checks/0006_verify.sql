-- Elevate · checks for migration 0006. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['quiz_attempts','student_answers','student_topic_stats']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('quiz_attempts','student_answers','student_topic_stats')

union all
select 'students still cannot read questions directly', not exists (
  select 1 from pg_policies where tablename in ('questions', 'answer_options') and qual not like '%is_admin()%')

union all
select 'browsers cannot write attempts', not has_table_privilege('authenticated', 'public.quiz_attempts', 'insert')
  and not has_table_privilege('authenticated', 'public.quiz_attempts', 'update')

union all
select 'browsers cannot write answers', not has_table_privilege('authenticated', 'public.student_answers', 'insert')
  and not has_table_privilege('authenticated', 'public.student_answers', 'update')

union all
select 'signed-out visitors cannot read attempts', not has_table_privilege('anon', 'public.quiz_attempts', 'select')

union all
select 'signed-out visitors cannot start practice',
  not has_function_privilege('anon', 'public.start_practice(uuid, integer, public.question_difficulty, uuid, integer)', 'execute')

union all
select 'signed-out visitors cannot submit answers',
  not has_function_privilege('anon', 'public.submit_answer(uuid, uuid, uuid, text, integer)', 'execute')

union all
select 'marking works: numbers', public.typed_answer_correct('numerical', '1,200', array['1200'])
  and not public.typed_answer_correct('numerical', '120', array['1200'])

union all
select 'marking works: text', public.typed_answer_correct('text', ' One Half. ', array['one half']);
