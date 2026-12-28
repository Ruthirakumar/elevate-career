-- Elevate · 0008 · Study planner and progress analytics (spec §7, §8, §11)
--
--   1. learning_settings   One row of admin-editable rules: when a topic counts
--                          as weak or mastered, and the daily activity target.
--   2. study_tasks         A parent's weekly plan for a child: one row per
--                          activity (practice a topic, read a lesson, sit a
--                          mock, or free-form revision) with a due date.
--   3. student_overview()  Everything the dashboards show, computed from real
--                          practice, mock and planner data. Rule-based
--                          recommendations; no AI is called.
--
-- Security
--   * Parents write tasks only for their own children (RLS + is_parent_of).
--   * Students read their tasks and tick them off through a function that
--     can change nothing else.
--   * student_overview() checks the caller is the student, their parent or an
--     admin before reading anything.
--
-- Run after 0001–0007. Safe to run once; it does not change existing data.

/* ------------------------------ settings ---------------------------- */

create table public.learning_settings (
  id                    boolean primary key default true check (id),
  -- A topic is "weak" when accuracy is below this, once enough answers exist.
  weak_threshold        smallint not null default 60 check (weak_threshold between 1 and 100),
  weak_min_answers      smallint not null default 5 check (weak_min_answers between 1 and 200),
  -- A topic is "mastered" at or above this accuracy, with enough answers.
  mastery_threshold     smallint not null default 80 check (mastery_threshold between 1 and 100),
  mastery_min_answers   smallint not null default 10 check (mastery_min_answers between 1 and 500),
  -- Activities per day (finished practice sessions, mocks and ticked tasks).
  daily_target          smallint not null default 3 check (daily_target between 1 and 20),
  updated_by            uuid references public.profiles (id) on delete set null,
  updated_at            timestamptz not null default now(),
  check (mastery_threshold >= weak_threshold)
);
insert into public.learning_settings (id) values (true);
create trigger learning_settings_updated_at before update on public.learning_settings
  for each row execute function public.set_updated_at();
comment on table public.learning_settings is 'Single row of rules for weak/mastered topics and the daily target. Admin-editable.';

alter table public.learning_settings enable row level security;
revoke all on public.learning_settings from anon, authenticated;
grant all on public.learning_settings to service_role;
grant select, update on public.learning_settings to authenticated;
create policy "learning_settings: anyone signed in reads" on public.learning_settings for select to authenticated using (true);
create policy "learning_settings: admins update" on public.learning_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

/* ------------------------------ planner ----------------------------- */

create type public.study_activity as enum ('practice', 'lesson', 'mock', 'revision');

create table public.study_tasks (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.student_profiles (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null,
  activity         public.study_activity not null,
  subject_id       uuid references public.subjects (id) on delete set null,
  topic_id         uuid references public.topics (id) on delete set null,
  lesson_id        uuid references public.lessons (id) on delete set null,
  mock_exam_id     uuid references public.mock_exams (id) on delete set null,
  title            text not null check (char_length(btrim(title)) between 1 and 120),
  notes            text check (char_length(notes) <= 500),
  due_date         date not null,
  -- Practice tasks: questions to answer in the topic between creation and the due date.
  target_questions smallint check (target_questions between 1 and 200),
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (activity <> 'practice' or topic_id is not null),
  check (activity <> 'lesson' or lesson_id is not null),
  check (activity <> 'mock' or mock_exam_id is not null)
);
create index study_tasks_student_due_idx on public.study_tasks (student_id, due_date);
create trigger study_tasks_updated_at before update on public.study_tasks
  for each row execute function public.set_updated_at();
comment on table public.study_tasks is 'Planner: activities a parent sets for a child, by due date.';

-- Keeps tasks consistent: subject follows the topic/lesson, the lesson and mock
-- must be published, and a parent can't flood a child's planner.
create function public.study_tasks_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_topic uuid;
begin
  -- Only new choices are checked, so a later unpublish doesn't lock old tasks.
  if new.lesson_id is not null then
    select topic_id into v_topic from public.lessons where id = new.lesson_id
      and (status = 'published' or (tg_op = 'UPDATE' and new.lesson_id = old.lesson_id));
    if v_topic is null then
      raise exception 'Choose a published lesson.' using errcode = '22023';
    end if;
    new.topic_id := v_topic;
  end if;
  if new.topic_id is not null then
    select subject_id into new.subject_id from public.topics where id = new.topic_id
      and (is_active or (tg_op = 'UPDATE' and new.topic_id = old.topic_id));
    if new.subject_id is null then
      raise exception 'Choose an active topic.' using errcode = '22023';
    end if;
  end if;
  if new.mock_exam_id is not null and (tg_op = 'INSERT' or new.mock_exam_id is distinct from old.mock_exam_id)
     and not exists (select 1 from public.mock_exams where id = new.mock_exam_id and status = 'published') then
    raise exception 'Choose a published mock exam.' using errcode = '22023';
  end if;
  if new.activity <> 'practice' then
    new.target_questions := null;
  end if;
  new.title := btrim(new.title);
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    if (select count(*) from public.study_tasks
        where student_id = new.student_id and created_at > now() - interval '1 hour') >= 100 then
      raise exception 'That''s a lot of tasks at once. Please wait a while before adding more.' using errcode = '54000';
    end if;
    if new.due_date < (now() at time zone 'Europe/London')::date - 7
       or new.due_date > (now() at time zone 'Europe/London')::date + 120 then
      raise exception 'Pick a due date within the next four months.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger study_tasks_before_write before insert or update on public.study_tasks
  for each row execute function public.study_tasks_before_write();

alter table public.study_tasks enable row level security;
revoke all on public.study_tasks from anon, authenticated;
grant all on public.study_tasks to service_role;
grant select, insert, update, delete on public.study_tasks to authenticated;
create policy "study_tasks: student, parent or admin reads" on public.study_tasks for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_admin());
create policy "study_tasks: parent adds" on public.study_tasks for insert to authenticated
  with check (public.is_parent_of(student_id));
create policy "study_tasks: parent edits" on public.study_tasks for update to authenticated
  using (public.is_parent_of(student_id)) with check (public.is_parent_of(student_id));
create policy "study_tasks: parent deletes" on public.study_tasks for delete to authenticated
  using (public.is_parent_of(student_id));

-- Students tick a task off (or undo it). Nothing else about the task changes.
create function public.set_study_task_done(p_task uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
begin
  update public.study_tasks
  set completed_at = case when p_done then coalesce(completed_at, now()) else null end
  where id = p_task and student_id = v_student;
  if not found then
    raise exception 'Task not found.' using errcode = 'P0002';
  end if;
end;
$$;

/* ------------------------------ analytics --------------------------- */

-- Progress of one task: 0–100. Practice tasks count questions answered in the
-- topic since the task was set; lessons/mocks are done when the student has
-- finished the mock (or ticked it off); anything ticked off is 100.
create function public.study_task_progress(t public.study_tasks)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when t.completed_at is not null then 100
    when t.activity = 'practice' then least(100, round(100.0 * (
        (select count(*) from public.student_answers a join public.questions q on q.id = a.question_id
          where a.student_id = t.student_id and q.topic_id = t.topic_id and a.answered_at >= t.created_at)
      + (select count(*) from public.mock_answers a join public.mock_attempts m on m.id = a.attempt_id
           join public.questions q on q.id = a.question_id
          where a.student_id = t.student_id and q.topic_id = t.topic_id and m.status = 'submitted'
            and m.submitted_at >= t.created_at and (a.selected_option_id is not null or coalesce(a.answer_text, '') <> ''))
      ) / coalesce(t.target_questions, 10)))::smallint
    when t.activity = 'mock' then case when exists (
        select 1 from public.mock_attempts m where m.student_id = t.student_id and m.mock_exam_id = t.mock_exam_id
          and m.status = 'submitted' and m.submitted_at >= t.created_at) then 100 else 0 end
    else 0
  end;
$$;
revoke all on function public.study_task_progress(public.study_tasks) from public, anon, authenticated;

-- One task as the JSON the app renders.
create function public.study_task_json(t public.study_tasks)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id, 'activity', t.activity, 'title', t.title, 'notes', t.notes, 'dueDate', t.due_date,
    'subjectName', sb.name, 'themeKey', sb.theme_key, 'topicId', t.topic_id, 'topic', tp.name,
    'lessonId', t.lesson_id, 'mockExamId', t.mock_exam_id, 'targetQuestions', t.target_questions,
    'completedAt', t.completed_at, 'progress', public.study_task_progress(t))
  from (select 1) one
  left join public.subjects sb on sb.id = t.subject_id
  left join public.topics tp on tp.id = t.topic_id;
$$;
revoke all on function public.study_task_json(public.study_tasks) from public, anon, authenticated;

-- Everything a dashboard needs for one student, as JSON. Dates and weeks use
-- UK time (Europe/London), with weeks starting on Monday.
create function public.student_overview(p_student uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.learning_settings;
  v_year smallint;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_week_start date := date_trunc('week', (now() at time zone 'Europe/London'))::date;
  r jsonb;
begin
  if p_student is null or not (p_student = auth.uid() or public.is_parent_of(p_student) or public.is_admin()) then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  select year_group into v_year from public.student_profiles where id = p_student;
  if v_year is null then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  select * into s from public.learning_settings limit 1;

  with
  -- Every answered question with its UK date and time spent (mocks: an equal
  -- share of the sitting's time per question).
  ans as (
    select (a.answered_at at time zone 'Europe/London')::date as day, a.answered_at as at, a.is_correct as correct,
           coalesce(a.time_spent_seconds, 0)::numeric as seconds
    from public.student_answers a
    where a.student_id = p_student
    union all
    select (m.submitted_at at time zone 'Europe/London')::date, m.submitted_at, coalesce(a.is_correct, false),
           extract(epoch from (m.submitted_at - m.started_at)) / greatest(m.question_count, 1)
    from public.mock_answers a join public.mock_attempts m on m.id = a.attempt_id
    where a.student_id = p_student and m.status = 'submitted'
      and (a.selected_option_id is not null or coalesce(a.answer_text, '') <> '')
  ),
  -- Streak: the run of consecutive days with an answer that ends today or yesterday.
  islands as (
    select day, day - (row_number() over (order by day))::int as grp from (select distinct day from ans) d
  ),
  streak as (
    select count(*)::int as days from islands
    where grp = (select grp from islands order by day desc limit 1)
      and (select max(day) from islands) >= v_today - 1
  ),
  stats as (
    select st.*, t.name as topic_name, t.sort_order as topic_order, t.is_active,
           case when st.answered > 0 then round(100.0 * st.correct / st.answered)::int else 0 end as acc
    from public.student_topic_stats st join public.topics t on t.id = st.topic_id
    where st.student_id = p_student
  ),
  available as (
    select distinct q.topic_id from public.questions q
    where q.status = 'published' and (q.year_group is null or q.year_group <= v_year)
  ),
  subj as (
    select sb.id, sb.name, sb.theme_key, sb.sort_order,
      (select count(*) from public.topics t where t.subject_id = sb.id and t.is_active) as topics_total,
      (select count(*) from stats x where x.subject_id = sb.id and x.is_active
         and x.answered >= s.mastery_min_answers and x.acc >= s.mastery_threshold) as topics_mastered,
      (select count(*) from stats x where x.subject_id = sb.id and x.is_active and x.answered > 0) as topics_started,
      (select case when sum(x.answered) > 0 then round(100.0 * sum(x.correct) / sum(x.answered))::int end
         from stats x where x.subject_id = sb.id) as accuracy,
      (select jsonb_build_object('topicId', t.id, 'name', t.name)
         from public.topics t left join stats x on x.topic_id = t.id
         where t.subject_id = sb.id and t.is_active
           and not (coalesce(x.answered, 0) >= s.mastery_min_answers and coalesce(x.acc, 0) >= s.mastery_threshold)
         order by (t.id in (select topic_id from available)) desc, t.sort_order, t.name limit 1) as next_topic
    from public.subjects sb where sb.is_active
  ),
  weak as (
    select x.topic_id, x.topic_name, x.acc, x.answered, sb.name as subject_name, sb.theme_key
    from stats x join public.subjects sb on sb.id = x.subject_id
    where x.is_active and x.answered >= s.weak_min_answers and x.acc < s.weak_threshold
    order by x.acc, x.answered desc limit 5
  ),
  -- Rule-based recommendations: weak topics first, then topics not practised
  -- for two weeks that aren't mastered, then the next new topic per subject.
  recs as (
    select * from (
      select 1 as rank, w.topic_id, w.topic_name, w.subject_name, w.theme_key, 'weak' as reason, w.acc as accuracy
      from weak w where w.topic_id in (select topic_id from available)
      union all
      select 2, x.topic_id, x.topic_name, sb.name, sb.theme_key, 'stale', x.acc
      from stats x join public.subjects sb on sb.id = x.subject_id
      where x.is_active and x.last_answered_at < now() - interval '14 days' and x.acc < s.mastery_threshold
        and not (x.answered >= s.weak_min_answers and x.acc < s.weak_threshold)
        and x.topic_id in (select topic_id from available)
      union all
      select 3, t.id, t.name, sb.name, sb.theme_key, 'new', null
      from public.subjects sb
      cross join lateral (
        select t.id, t.name from public.topics t
        where t.subject_id = sb.id and t.is_active and t.id in (select topic_id from available)
          and not exists (select 1 from stats x where x.topic_id = t.id)
        order by t.sort_order, t.name limit 1) t
      where sb.is_active
    ) z order by rank, accuracy nulls last limit 6
  ),
  week_days as (
    select d::date as day from generate_series(v_week_start, v_week_start + 6, interval '1 day') d
  ),
  week_activity as (
    select wd.day, count(a.day) as questions, coalesce(round(sum(a.seconds) / 60.0), 0)::int as minutes
    from week_days wd left join ans a on a.day = wd.day
    group by wd.day
  ),
  practice as (
    select qa.id, qa.completed_at, qa.score, qa.max_score, qa.correct_count, qa.question_count,
           t.name as topic_name, sb.name as subject_name, sb.theme_key
    from public.quiz_attempts qa join public.topics t on t.id = qa.topic_id join public.subjects sb on sb.id = qa.subject_id
    where qa.student_id = p_student and qa.status = 'completed'
    order by qa.completed_at desc limit 20
  ),
  mocks as (
    select m.id, m.submitted_at, m.score, m.max_score, m.correct_count, m.question_count, e.title
    from public.mock_attempts m join public.mock_exams e on e.id = m.mock_exam_id
    where m.student_id = p_student and m.status = 'submitted'
    order by m.submitted_at desc limit 20
  ),
  tasks as (
    select st.due_date, st.created_at, st.completed_at, public.study_task_json(st) as j
    from public.study_tasks st
    where st.student_id = p_student
      and (st.completed_at is null and st.due_date >= v_today - 14
           or st.completed_at is not null and st.due_date >= v_today - 7)
  ),
  totals as (
    select count(*) as answered, count(*) filter (where correct) as correct,
           count(*) filter (where day >= v_week_start) as week_questions,
           coalesce(round(sum(seconds) filter (where day >= v_week_start) / 60.0), 0)::int as week_minutes,
           count(*) filter (where at >= now() - interval '7 days') as last7,
           count(*) filter (where at >= now() - interval '7 days' and correct) as last7_correct,
           count(*) filter (where at >= now() - interval '14 days' and at < now() - interval '7 days') as prev7,
           count(*) filter (where at >= now() - interval '14 days' and at < now() - interval '7 days' and correct) as prev7_correct
    from ans
  ),
  today as (
    select (select count(*) from public.quiz_attempts where student_id = p_student and status = 'completed'
              and (completed_at at time zone 'Europe/London')::date = v_today)
         + (select count(*) from public.mock_attempts where student_id = p_student and status = 'submitted'
              and (submitted_at at time zone 'Europe/London')::date = v_today)
         + (select count(*) from public.study_tasks where student_id = p_student and completed_at is not null
              and (completed_at at time zone 'Europe/London')::date = v_today) as done
  )
  select jsonb_build_object(
    'generatedAt', now(),
    'today', v_today,
    'weekStart', v_week_start,
    'settings', jsonb_build_object('weakThreshold', s.weak_threshold, 'weakMinAnswers', s.weak_min_answers,
                                   'masteryThreshold', s.mastery_threshold, 'masteryMinAnswers', s.mastery_min_answers,
                                   'dailyTarget', s.daily_target),
    'totals', (select jsonb_build_object(
        'answered', answered, 'correct', correct,
        'accuracy', case when answered > 0 then round(100.0 * correct / answered)::int end,
        'questionsThisWeek', week_questions, 'minutesThisWeek', week_minutes,
        'accuracyLast7', case when last7 > 0 then round(100.0 * last7_correct / last7)::int end,
        'accuracyPrev7', case when prev7 > 0 then round(100.0 * prev7_correct / prev7)::int end,
        'practiceSessions', (select count(*) from public.quiz_attempts where student_id = p_student and status = 'completed'),
        'mocksTaken', (select count(*) from public.mock_attempts where student_id = p_student and status = 'submitted'),
        'tasksDone', (select count(*) from public.study_tasks where student_id = p_student and completed_at is not null))
      from totals),
    'streakDays', (select days from streak),
    'doneToday', (select done from today),
    'subjects', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'themeKey', theme_key, 'topicsTotal', topics_total, 'topicsMastered', topics_mastered,
        'topicsStarted', topics_started, 'accuracy', accuracy, 'nextTopic', next_topic) order by sort_order, name), '[]'::jsonb) from subj),
    'weakTopics', (select coalesce(jsonb_agg(jsonb_build_object(
        'topicId', topic_id, 'topic', topic_name, 'subjectName', subject_name, 'themeKey', theme_key,
        'accuracy', acc, 'answered', answered) order by acc, answered desc), '[]'::jsonb) from weak),
    'recommendations', (select coalesce(jsonb_agg(jsonb_build_object(
        'topicId', topic_id, 'topic', topic_name, 'subjectName', subject_name, 'themeKey', theme_key,
        'reason', reason, 'accuracy', accuracy) order by rank, accuracy nulls last), '[]'::jsonb) from recs),
    'activity', (select jsonb_agg(jsonb_build_object('date', day, 'questions', questions, 'minutes', minutes) order by day) from week_activity),
    'practice', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'completedAt', completed_at, 'score', score, 'maxScore', max_score, 'correct', correct_count,
        'questions', question_count, 'topic', topic_name, 'subjectName', subject_name, 'themeKey', theme_key)
        order by completed_at desc), '[]'::jsonb) from practice),
    'mocks', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'submittedAt', submitted_at, 'score', score, 'maxScore', max_score, 'correct', correct_count,
        'questions', question_count, 'title', title) order by submitted_at desc), '[]'::jsonb) from mocks),
    'tasks', (select coalesce(jsonb_agg(j order by (completed_at is not null), due_date, created_at), '[]'::jsonb) from tasks)
  ) into r;

  return r;
end;
$$;

-- Tasks due in a date range (the planner's week view), with progress.
create function public.student_tasks(p_student uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_student is null or not (p_student = auth.uid() or public.is_parent_of(p_student) or public.is_admin()) then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'Choose a range of up to two months.' using errcode = '22023';
  end if;
  return (select coalesce(jsonb_agg(public.study_task_json(t) order by t.due_date, t.created_at), '[]'::jsonb)
          from public.study_tasks t
          where t.student_id = p_student and t.due_date between p_from and p_to);
end;
$$;

-- Parents choose mocks for the planner, so they can see published ones
-- (title and instructions only; the question list stays admin-only).
create policy "mock_exams: parents see published" on public.mock_exams for select to authenticated
  using (status = 'published' and public.my_role() = 'parent');

revoke all on function public.set_study_task_done(uuid, boolean) from public, anon;
revoke all on function public.student_overview(uuid) from public, anon;
grant execute on function public.set_study_task_done(uuid, boolean) to authenticated;
grant execute on function public.student_overview(uuid) to authenticated;
revoke all on function public.student_tasks(uuid, date, date) from public, anon;
grant execute on function public.student_tasks(uuid, date, date) to authenticated;
