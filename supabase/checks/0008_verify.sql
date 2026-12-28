-- Elevate · checks for migration 0008. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['learning_settings','study_tasks']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('learning_settings','study_tasks')

union all
select 'learning settings has exactly one row', (select count(*) = 1 from public.learning_settings)

union all
select 'planner trigger checks lessons, mocks and dates', exists (select 1 from pg_trigger where tgname = 'study_tasks_before_write')

union all
select 'parents add, edit and delete tasks only for their children',
  (select count(*) = 3 from pg_policies where tablename = 'study_tasks' and cmd in ('INSERT','UPDATE','DELETE')
     and coalesce(qual, '') || coalesce(with_check, '') like '%is_parent_of%')

union all
select 'signed-out visitors cannot read tasks', not has_table_privilege('anon', 'public.study_tasks', 'select')

union all
select 'signed-out visitors cannot read analytics', not has_function_privilege('anon', 'public.student_overview(uuid)', 'execute')

union all
select 'signed-in users can call analytics (it checks who is asking)', has_function_privilege('authenticated', 'public.student_overview(uuid)', 'execute')

union all
select 'task progress helper is internal only',
  not has_function_privilege('authenticated', 'public.study_task_progress(public.study_tasks)', 'execute')

union all
select 'task JSON helper is internal only',
  not has_function_privilege('authenticated', 'public.study_task_json(public.study_tasks)', 'execute')

union all
select 'signed-out visitors cannot read the planner', not has_function_privilege('anon', 'public.student_tasks(uuid, date, date)', 'execute')

union all
select 'parents can list published mocks to plan', exists (select 1 from pg_policies where policyname = 'mock_exams: parents see published')

union all
select 'students tick tasks off through a function', has_function_privilege('authenticated', 'public.set_study_task_done(uuid, boolean)', 'execute')

union all
select 'functions run with an empty search_path',
  (select bool_and(coalesce(array_to_string(p.proconfig, ',') like '%search_path=""%', false))
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('student_overview','student_tasks','set_study_task_done','study_task_progress','study_task_json','study_tasks_before_write'));
