-- Elevate · 0006 · Practice engine (spec §5E, §9)
--
-- Students practise published questions from the shared bank. Every attempt
-- and answer is stored per student; questions are never copied.
--
-- Students still cannot read the question tables. They get questions only
-- through the functions below, which never send a correct answer or
-- explanation before the student has answered (or the attempt is finished).
-- Marking happens here, in the database, so it can't be faked by a browser.
--
-- Run after 0001–0005. Safe to run once; it does not change existing data.

create type public.attempt_status as enum ('in_progress', 'completed');

/* ------------------------------ tables ------------------------------ */

create table public.quiz_attempts (
  id                 uuid primary key default gen_random_uuid(),
  student_id         uuid not null references public.student_profiles (id) on delete cascade,
  subject_id         uuid not null references public.subjects (id) on delete restrict,
  topic_id           uuid not null references public.topics (id) on delete restrict,
  subtopic_id        uuid references public.subtopics (id) on delete set null,
  difficulty         public.question_difficulty,              -- null = any
  time_limit_seconds integer check (time_limit_seconds between 60 and 7200), -- null = untimed
  retry_of           uuid references public.quiz_attempts (id) on delete set null,
  -- The questions, in the order shown. Questions are never hard-deleted once
  -- published, so these stay valid.
  question_ids       uuid[] not null check (cardinality(question_ids) between 1 and 50),
  status             public.attempt_status not null default 'in_progress',
  question_count     smallint not null,
  answered_count     smallint not null default 0,
  correct_count      smallint not null default 0,
  score              smallint not null default 0,
  max_score          smallint not null,
  started_at         timestamptz not null default now(),
  completed_at       timestamptz,
  check (question_count = cardinality(question_ids)),
  check ((status = 'completed') = (completed_at is not null))
);
create index quiz_attempts_student_idx on public.quiz_attempts (student_id, started_at desc);
create index quiz_attempts_topic_idx on public.quiz_attempts (topic_id);
comment on table public.quiz_attempts is 'One practice session by one student. Written only through the practice functions.';

create table public.student_answers (
  id                 uuid primary key default gen_random_uuid(),
  attempt_id         uuid not null references public.quiz_attempts (id) on delete cascade,
  student_id         uuid not null references public.student_profiles (id) on delete cascade,
  question_id        uuid not null references public.questions (id) on delete cascade,
  -- Options are rewritten when an admin edits a question; the mark is kept.
  selected_option_id uuid references public.answer_options (id) on delete set null,
  selected_option_body text check (char_length(selected_option_body) <= 300),
  answer_text        text check (char_length(answer_text) <= 200),
  is_correct         boolean not null,
  marks_awarded      smallint not null check (marks_awarded >= 0),
  time_spent_seconds integer check (time_spent_seconds between 0 and 7200),
  answered_at        timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index student_answers_seen_idx on public.student_answers (student_id, question_id, answered_at desc);
create index student_answers_question_idx on public.student_answers (question_id);
comment on table public.student_answers is 'A student''s answer to one question in one attempt. The question itself is shared.';

-- Running totals per student and topic, for dashboards and recommendations.
create table public.student_topic_stats (
  student_id       uuid not null references public.student_profiles (id) on delete cascade,
  topic_id         uuid not null references public.topics (id) on delete cascade,
  subject_id       uuid not null references public.subjects (id) on delete cascade,
  answered         integer not null default 0,
  correct          integer not null default 0,
  last_answered_at timestamptz not null default now(),
  primary key (student_id, topic_id)
);
create index student_topic_stats_subject_idx on public.student_topic_stats (student_id, subject_id);

/* ------------------------------ access ------------------------------ */

alter table public.quiz_attempts enable row level security;
alter table public.student_answers enable row level security;
alter table public.student_topic_stats enable row level security;

revoke all on public.quiz_attempts, public.student_answers, public.student_topic_stats from anon, authenticated;
grant all on public.quiz_attempts, public.student_answers, public.student_topic_stats to service_role;
-- Read-only for signed-in users; every write goes through the functions below.
grant select on public.quiz_attempts, public.student_answers, public.student_topic_stats to authenticated;

create policy "quiz_attempts: own, parent or admin" on public.quiz_attempts for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_admin());
create policy "student_answers: own, parent or admin" on public.student_answers for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_admin());
create policy "student_topic_stats: own, parent or admin" on public.student_topic_stats for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_admin());

/* ------------------------------ marking ----------------------------- */

-- Typed answers: case, spacing, commas-with-spaces and a trailing full stop
-- don't matter. Numbers compare as numbers ("1,200" = "1200", "0.50" = "0.5").
create function public.typed_answer_correct(p_type public.question_type, p_given text, p_accepted text[])
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_given text := regexp_replace(public.normalize_text(p_given), '[.!]$', '');
  v_num numeric;
  v_a text;
begin
  if v_given = '' then return false; end if;
  if p_type = 'numerical' then
    begin
      v_num := replace(replace(v_given, ',', ''), ' ', '')::numeric;
    exception when others then
      return false;
    end;
    foreach v_a in array p_accepted loop
      begin
        if v_a::numeric = v_num then return true; end if;
      exception when others then
        null;
      end;
    end loop;
    return false;
  end if;
  foreach v_a in array p_accepted loop
    if regexp_replace(replace(regexp_replace(public.normalize_text(v_a), '[.!]$', ''), '"', ''), '\s*,\s*', ',', 'g')
     = regexp_replace(replace(v_given, '"', ''), '\s*,\s*', ',', 'g') then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

/* ----------------------------- functions ---------------------------- */

-- Raises unless the caller is a signed-in student; returns their id.
create function public.require_student()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.my_role() is distinct from 'student' then
    raise exception 'Only students can practise.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- How many published questions each active topic has, by difficulty.
-- Counts only, so students can see which topics are ready to practise.
create function public.practice_question_counts()
returns table (topic_id uuid, difficulty public.question_difficulty, available integer)
language sql
stable
security definer
set search_path = ''
as $$
  select q.topic_id, q.difficulty, count(*)::integer
  from public.questions q
  join public.topics t on t.id = q.topic_id and t.is_active
  where q.status = 'published' and auth.uid() is not null
  group by q.topic_id, q.difficulty;
$$;

-- Spec §5E: pick published questions for this topic (and difficulty), least
-- recently seen by this student first, and open an attempt.
create function public.start_practice(
  p_topic uuid,
  p_count integer default 10,
  p_difficulty public.question_difficulty default null,
  p_subtopic uuid default null,
  p_time_limit_seconds integer default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
  v_year smallint;
  v_subject uuid;
  v_ids uuid[];
  v_max integer;
  v_id uuid;
begin
  if p_count is null or p_count not between 1 and 30 then
    raise exception 'Choose between 1 and 30 questions.' using errcode = '22023';
  end if;
  if p_time_limit_seconds is not null and p_time_limit_seconds not between 60 and 7200 then
    raise exception 'The time limit must be between 1 and 120 minutes.' using errcode = '22023';
  end if;
  -- Rate limit: plenty for a child, stops a runaway script.
  if (select count(*) from public.quiz_attempts where student_id = v_student and started_at > now() - interval '1 hour') >= 60 then
    raise exception 'That''s a lot of practice for one hour! Take a break and try again soon.' using errcode = '54000';
  end if;

  select t.subject_id into v_subject
  from public.topics t join public.subjects s on s.id = t.subject_id
  where t.id = p_topic and t.is_active and s.is_active;
  if v_subject is null then
    raise exception 'That topic isn''t available.' using errcode = 'P0002';
  end if;
  if p_subtopic is not null and not exists (
    select 1 from public.subtopics where id = p_subtopic and topic_id = p_topic and is_active) then
    raise exception 'That subtopic isn''t available.' using errcode = 'P0002';
  end if;

  select year_group into v_year from public.student_profiles where id = v_student;

  select array_agg(id order by seen nulls first, r), sum(marks)
  into v_ids, v_max
  from (
    select q.id, q.marks,
      (select max(a.answered_at) from public.student_answers a where a.student_id = v_student and a.question_id = q.id) as seen,
      random() as r
    from public.questions q
    where q.status = 'published'
      and q.topic_id = p_topic
      and (p_subtopic is null or q.subtopic_id = p_subtopic)
      and (p_difficulty is null or q.difficulty = p_difficulty)
      and (q.year_group is null or q.year_group <= v_year)
    order by seen nulls first, r
    limit p_count
  ) pick;

  if v_ids is null then
    raise exception 'There are no questions for this choice yet.' using errcode = 'P0002';
  end if;

  insert into public.quiz_attempts (student_id, subject_id, topic_id, subtopic_id, difficulty, time_limit_seconds,
                                    question_ids, question_count, max_score)
  values (v_student, v_subject, p_topic, p_subtopic, p_difficulty, p_time_limit_seconds,
          v_ids, cardinality(v_ids), v_max)
  returning id into v_id;
  return v_id;
end;
$$;

-- An attempt with its questions. Correct answers and explanations appear only
-- for questions already answered, or for every question once it is finished.
-- Readable by the student, their parent, or an admin.
create function public.get_attempt(p_attempt uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.quiz_attempts;
  v_done boolean;
  v_questions jsonb;
begin
  select * into v from public.quiz_attempts where id = p_attempt;
  if v.id is null or not (v.student_id = auth.uid() or public.is_parent_of(v.student_id) or public.is_admin()) then
    raise exception 'Practice session not found.' using errcode = 'P0002';
  end if;
  v_done := v.status = 'completed';

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id,
      'position', ord.pos,
      'type', q.type,
      'stem', q.stem,
      'diagramSvg', q.diagram_svg,
      'marks', q.marks,
      'options', coalesce((
        select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body)
               -- Multiple choice is shuffled per attempt; true/false and visual keep their order.
               order by case when q.type = 'multiple_choice' then md5(p_attempt::text || o.id::text) else lpad(o.sort_order::text, 4, '0') end)
        from public.answer_options o where o.question_id = q.id), '[]'::jsonb),
      'answer', case when a.id is null then null else jsonb_build_object(
        'selectedOptionId', a.selected_option_id,
        'selectedOptionBody', a.selected_option_body,
        'answerText', a.answer_text,
        'isCorrect', a.is_correct,
        'marksAwarded', a.marks_awarded) end,
      'reveal', case when a.id is null and not v_done then null else jsonb_build_object(
        'correctOptionId', (select o.id from public.answer_options o where o.question_id = q.id and o.is_correct limit 1),
        'acceptedAnswers', to_jsonb(q.accepted_answers),
        'explanation', q.explanation) end
    ) order by ord.pos), '[]'::jsonb)
  into v_questions
  from unnest(v.question_ids) with ordinality as ord(qid, pos)
  join public.questions q on q.id = ord.qid
  left join public.student_answers a on a.attempt_id = v.id and a.question_id = q.id;

  return jsonb_build_object(
    'id', v.id,
    'studentId', v.student_id,
    'subjectId', v.subject_id,
    'topicId', v.topic_id,
    'subjectName', (select name from public.subjects where id = v.subject_id),
    'topicName', (select name from public.topics where id = v.topic_id),
    'difficulty', v.difficulty,
    'status', v.status,
    'timeLimitSeconds', v.time_limit_seconds,
    'startedAt', v.started_at,
    'completedAt', v.completed_at,
    'deadline', case when v.time_limit_seconds is null then null else v.started_at + make_interval(secs => v.time_limit_seconds) end,
    'questionCount', v.question_count,
    'answeredCount', v.answered_count,
    'correctCount', v.correct_count,
    'score', v.score,
    'maxScore', v.max_score,
    'retryOf', v.retry_of,
    'questions', v_questions
  );
end;
$$;

-- Closes an attempt. Unanswered questions score nothing.
create function public.finish_attempt(p_attempt uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
begin
  update public.quiz_attempts
  set status = 'completed', completed_at = now()
  where id = p_attempt and student_id = v_student and status = 'in_progress';
  if not found and not exists (select 1 from public.quiz_attempts where id = p_attempt and student_id = v_student) then
    raise exception 'Practice session not found.' using errcode = 'P0002';
  end if;
end;
$$;

-- Marks one answer, stores it, and returns the feedback.
-- One answer per question per attempt: practice shows the result straight away.
create function public.submit_answer(
  p_attempt uuid,
  p_question uuid,
  p_option uuid default null,
  p_text text default null,
  p_seconds integer default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
  v public.quiz_attempts;
  q public.questions;
  v_correct boolean;
  v_option_body text;
  v_marks smallint;
  v_correct_option uuid;
begin
  select * into v from public.quiz_attempts where id = p_attempt and student_id = v_student for update;
  if v.id is null then
    raise exception 'Practice session not found.' using errcode = 'P0002';
  end if;
  if v.status <> 'in_progress' then
    raise exception 'This practice session has finished.' using errcode = '55000';
  end if;
  -- A short grace period covers the network trip for a last-second answer.
  if v.time_limit_seconds is not null and now() > v.started_at + make_interval(secs => v.time_limit_seconds + 15) then
    update public.quiz_attempts set status = 'completed', completed_at = now() where id = v.id;
    return jsonb_build_object('timeUp', true);
  end if;
  if not (p_question = any (v.question_ids)) then
    raise exception 'That question isn''t part of this session.' using errcode = '22023';
  end if;
  if exists (select 1 from public.student_answers where attempt_id = v.id and question_id = p_question) then
    raise exception 'You''ve already answered this question.' using errcode = '23505';
  end if;

  select * into q from public.questions where id = p_question;
  select id into v_correct_option from public.answer_options where question_id = q.id and is_correct limit 1;

  if q.type in ('multiple_choice', 'true_false', 'visual') then
    if p_option is null then
      raise exception 'Choose an answer first.' using errcode = '22023';
    end if;
    select body, is_correct into v_option_body, v_correct
    from public.answer_options where id = p_option and question_id = q.id;
    if v_option_body is null then
      raise exception 'This question was just updated. Reload the page to see the latest version.' using errcode = '22023';
    end if;
  else
    if p_text is null or btrim(p_text) = '' then
      raise exception 'Type an answer first.' using errcode = '22023';
    end if;
    if char_length(p_text) > 200 then
      raise exception 'Keep your answer under 200 characters.' using errcode = '22023';
    end if;
    v_correct := public.typed_answer_correct(q.type, p_text, q.accepted_answers);
  end if;

  v_marks := case when v_correct then q.marks else 0 end;

  insert into public.student_answers (attempt_id, student_id, question_id, selected_option_id, selected_option_body,
                                      answer_text, is_correct, marks_awarded, time_spent_seconds)
  values (v.id, v_student, q.id, case when v_option_body is null then null else p_option end, v_option_body,
          case when v_option_body is null then btrim(p_text) end, v_correct, v_marks,
          case when p_seconds between 0 and 7200 then p_seconds end);

  update public.quiz_attempts
  set answered_count = answered_count + 1,
      correct_count = correct_count + case when v_correct then 1 else 0 end,
      score = score + v_marks
  where id = v.id;

  insert into public.student_topic_stats as s (student_id, topic_id, subject_id, answered, correct, last_answered_at)
  values (v_student, q.topic_id, q.subject_id, 1, case when v_correct then 1 else 0 end, now())
  on conflict (student_id, topic_id) do update
  set answered = s.answered + 1, correct = s.correct + excluded.correct, last_answered_at = now();

  return jsonb_build_object(
    'timeUp', false,
    'isCorrect', v_correct,
    'marksAwarded', v_marks,
    'correctOptionId', v_correct_option,
    'acceptedAnswers', to_jsonb(q.accepted_answers),
    'explanation', q.explanation
  );
end;
$$;

-- "Retry incorrect questions": a new untimed attempt with the questions the
-- student got wrong or skipped in a finished attempt.
create function public.start_retry(p_attempt uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
  v public.quiz_attempts;
  v_ids uuid[];
  v_max integer;
  v_id uuid;
begin
  select * into v from public.quiz_attempts where id = p_attempt and student_id = v_student;
  if v.id is null then
    raise exception 'Practice session not found.' using errcode = 'P0002';
  end if;
  if v.status <> 'completed' then
    raise exception 'Finish this session first.' using errcode = '55000';
  end if;
  if (select count(*) from public.quiz_attempts where student_id = v_student and started_at > now() - interval '1 hour') >= 60 then
    raise exception 'That''s a lot of practice for one hour! Take a break and try again soon.' using errcode = '54000';
  end if;

  select array_agg(q.id order by ord.pos), sum(q.marks)
  into v_ids, v_max
  from unnest(v.question_ids) with ordinality as ord(qid, pos)
  join public.questions q on q.id = ord.qid and q.status = 'published'
  left join public.student_answers a on a.attempt_id = v.id and a.question_id = q.id
  where a.id is null or not a.is_correct;

  if v_ids is null then
    raise exception 'Nothing to retry — you got every question right!' using errcode = 'P0002';
  end if;

  insert into public.quiz_attempts (student_id, subject_id, topic_id, subtopic_id, difficulty, retry_of,
                                    question_ids, question_count, max_score)
  values (v_student, v.subject_id, v.topic_id, v.subtopic_id, v.difficulty, v.id, v_ids, cardinality(v_ids), v_max)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.typed_answer_correct(public.question_type, text, text[]) from public, anon, authenticated;
revoke all on function public.require_student() from public, anon;
revoke all on function public.practice_question_counts() from public, anon;
revoke all on function public.start_practice(uuid, integer, public.question_difficulty, uuid, integer) from public, anon;
revoke all on function public.get_attempt(uuid) from public, anon;
revoke all on function public.finish_attempt(uuid) from public, anon;
revoke all on function public.submit_answer(uuid, uuid, uuid, text, integer) from public, anon;
revoke all on function public.start_retry(uuid) from public, anon;
grant execute on function public.require_student() to authenticated;
grant execute on function public.practice_question_counts() to authenticated;
grant execute on function public.start_practice(uuid, integer, public.question_difficulty, uuid, integer) to authenticated;
grant execute on function public.get_attempt(uuid) to authenticated;
grant execute on function public.finish_attempt(uuid) to authenticated;
grant execute on function public.submit_answer(uuid, uuid, uuid, text, integer) to authenticated;
grant execute on function public.start_retry(uuid) to authenticated;
