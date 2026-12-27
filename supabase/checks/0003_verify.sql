-- Elevate · checks for migration 0003. Read-only: changes nothing.
-- Every row should show ok = true.

select 'table exists: ' || t as check, to_regclass('public.' || t) is not null as ok
from unnest(array['subjects','topics','subtopics','lessons']) as t

union all
select 'RLS enabled: ' || c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('subjects','topics','subtopics','lessons')

union all
select 'four subjects seeded', (select count(*) from public.subjects where slug in ('maths','english','verbal','non-verbal')) = 4

union all
select 'spec topics seeded (34)', (select count(*) from public.topics) >= 34

union all
select 'signed-out visitors cannot read subjects', not has_table_privilege('anon', 'public.subjects', 'select');
