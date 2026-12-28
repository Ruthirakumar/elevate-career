-- Elevate · 0007 · Mock examinations (spec §10)
--
-- Admins build mock exams from approved or published questions; the same
-- question can appear in many mocks. Students sit a mock against a countdown,
-- can change answers and mark questions for review until they submit, and
-- then get automatic marking with subject- and topic-level results.
--
-- As with practice, students never read the question tables: the functions
-- below serve questions without answers and do the marking.
--
-- Run after 0001–0006.

create type public.mock_status as enum ('draft', 'published', 'archived');
create type public.mock_attempt_status as enum ('in_progress', 'submitted');

/* ------------------------------ tables ------------------------------ */

create table public.mock_exams (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(btrim(title)) between 3 and 120),
  instructions       text not null default '' check (char_length(instructions) <= 4000),
  time_limit_minutes smallint not null default 50 check (time_limit_minutes between 5 and 180),
  -- Who it's for (UK Year 3–6); null = any.
  year_group         smallint check (year_group between 3 and 6),
  status             public.mock_status not null default 'draft',
  created_by         uuid references public.profiles (id) on delete set null,
  published_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger mock_exams_updated_at before update on public.mock_exams
  for each row execute function public.set_updated_at();

create table public.mock_exam_questions (
  mock_exam_id uuid not null references public.mock_exams (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete restrict,
  position     smallint not null check (position between 1 and 200),
  primary key (mock_exam_id, question_id),
  unique (mock_exam_id, position) deferrable initially deferred
);
create index mock_exam_questions_question_idx on public.mock_exam_questions (question_id);

create table public.mock_attempts (
  id             uuid primary key default gen_random_uuid(),
  mock_exam_id   uuid not null references public.mock_exams (id) on delete restrict,
  student_id     uuid not null references public.student_profiles (id) on delete cascade,
  -- Snapshot of the paper when the student started.
  question_ids   uuid[] not null check (cardinality(question_ids) between 1 and 200),
  status         public.mock_attempt_status not null default 'in_progress',
  started_at     timestamptz not null default now(),
  deadline       timestamptz not null,
  submitted_at   timestamptz,
  question_count smallint not null,
  answered_count smallint,
  correct_count  smallint,
  score          smallint,
  max_score      smallint not null,
  check ((status = 'submitted') = (submitted_at is not null))
);
create index mock_attempts_student_idx on public.mock_attempts (student_id, started_at desc);
create index mock_attempts_mock_idx on public.mock_attempts (mock_exam_id);
-- One unfinished sitting per student per mock.
create unique index mock_attempts_one_open on public.mock_attempts (mock_exam_id, student_id) where status = 'in_progress';

create table public.mock_answers (
  attempt_id           uuid not null references public.mock_attempts (id) on delete cascade,
  question_id          uuid not null references public.questions (id) on delete cascade,
  student_id           uuid not null references public.student_profiles (id) on delete cascade,
  selected_option_id   uuid references public.answer_options (id) on delete set null,
  selected_option_body text check (char_length(selected_option_body) <= 300),
  answer_text          text check (char_length(answer_text) <= 200),
  flagged              boolean not null default false,
  -- Filled in when the paper is submitted.
  is_correct           boolean,
  marks_awarded        smallint,
  updated_at           timestamptz not null default now(),
  primary key (attempt_id, question_id)
);
create index mock_answers_student_idx on public.mock_answers (student_id);

/* ---------------------------- rules (admin) ------------------------- */

-- Only approved or published questions go into a mock, and only while it is a draft.
create function public.mock_exam_questions_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mock uuid := coalesce(new.mock_exam_id, old.mock_exam_id);
begin
  if (select status from public.mock_exams where id = v_mock) <> 'draft' then
    raise exception 'Move the mock back to draft before changing its questions.' using errcode = '55000';
  end if;
  if tg_op <> 'DELETE' and not exists (
    select 1 from public.questions where id = new.question_id and status in ('approved', 'published')) then
    raise exception 'Only approved or published questions can go into a mock.' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger mock_exam_questions_check before insert or update or delete on public.mock_exam_questions
  for each row execute function public.mock_exam_questions_check();

create function public.mock_exams_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    if tg_op = 'INSERT' or not exists (select 1 from public.mock_exam_questions where mock_exam_id = new.id) then
      raise exception 'Add at least one question before publishing.' using errcode = '23514';
    end if;
    new.published_at := now();
  end if;
  return new;
end;
$$;
create trigger mock_exams_before_write before insert or update on public.mock_exams
  for each row execute function public.mock_exams_before_write();

/* ------------------------------ access ------------------------------ */

alter table public.mock_exams enable row level security;
alter table public.mock_exam_questions enable row level security;
alter table public.mock_attempts enable row level security;
alter table public.mock_answers enable row level security;

revoke all on public.mock_exams, public.mock_exam_questions, public.mock_attempts, public.mock_answers from anon, authenticated;
grant all on public.mock_exams, public.mock_exam_questions, public.mock_attempts, public.mock_answers to service_role;
grant select, insert, update, delete on public.mock_exams, public.mock_exam_questions to authenticated;
grant select on public.mock_attempts, public.mock_answers to authenticated;

-- Admins manage mocks. Students see published mocks (titles, instructions, timing) only.
create policy "mock_exams: admin all" on public.mock_exams for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "mock_exams: students see published" on public.mock_exams for select to authenticated
  using (status = 'published' and public.my_role() = 'student');
create policy "mock_exams: parents see ones their child sat" on public.mock_exams for select to authenticated
  using (exists (select 1 from public.mock_attempts a where a.mock_exam_id = mock_exams.id and public.is_parent_of(a.student_id)));
create policy "mock_exam_questions: admin all" on public.mock_exam_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "mock_attempts: own, parent or admin" on public.mock_attempts for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_admin());
create policy "mock_answers: own, parent or admin" on public.mock_answers for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_admin());

/* ---------------------------- functions ----------------------------- */

-- Marks every answer of a sitting and closes it. Internal: called by the
-- functions below (on submit, or when the time has run out).
create function public.mark_mock_attempt(p_attempt uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.mock_attempts;
begin
  select * into v from public.mock_attempts where id = p_attempt for update;
  if v.status <> 'in_progress' then return; end if;

  update public.mock_answers a
  set is_correct = case
        when q.type in ('multiple_choice', 'true_false', 'visual')
          then coalesce((select o.is_correct from public.answer_options o where o.id = a.selected_option_id), false)
        else coalesce(a.answer_text, '') <> '' and public.typed_answer_correct(q.type, a.answer_text, q.accepted_answers)
      end
  from public.questions q
  where a.attempt_id = v.id and q.id = a.question_id;
  update public.mock_answers a set marks_awarded = case when a.is_correct then q.marks else 0 end
  from public.questions q where a.attempt_id = v.id and q.id = a.question_id;

  -- Count towards the student's topic statistics, like practice does.
  insert into public.student_topic_stats as s (student_id, topic_id, subject_id, answered, correct, last_answered_at)
  select v.student_id, q.topic_id, q.subject_id, count(*), count(*) filter (where a.is_correct), now()
  from public.mock_answers a join public.questions q on q.id = a.question_id
  where a.attempt_id = v.id and (a.selected_option_id is not null or coalesce(a.answer_text, '') <> '')
  group by q.topic_id, q.subject_id
  on conflict (student_id, topic_id) do update
  set answered = s.answered + excluded.answered, correct = s.correct + excluded.correct, last_answered_at = now();

  update public.mock_attempts m
  set status = 'submitted',
      submitted_at = least(now(), m.deadline + interval '15 seconds'),
      answered_count = (select count(*) from public.mock_answers a where a.attempt_id = v.id
                        and (a.selected_option_id is not null or coalesce(a.answer_text, '') <> '')),
      correct_count = (select count(*) from public.mock_answers a where a.attempt_id = v.id and a.is_correct),
      score = (select coalesce(sum(a.marks_awarded), 0) from public.mock_answers a where a.attempt_id = v.id)
  where m.id = v.id;
end;
$$;

-- Published mocks for the signed-in student, with their latest sitting.
create function public.available_mocks()
returns table (
  id uuid, title text, instructions text, time_limit_minutes smallint, question_count integer,
  subjects text[], open_attempt uuid, last_attempt uuid, last_score smallint, last_max smallint, last_submitted_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.title, m.instructions, m.time_limit_minutes,
    (select count(*)::integer from public.mock_exam_questions mq join public.questions q on q.id = mq.question_id
      where mq.mock_exam_id = m.id and q.status in ('approved', 'published')),
    (select array_agg(distinct s.name) from public.mock_exam_questions mq join public.questions q on q.id = mq.question_id
      join public.subjects s on s.id = q.subject_id where mq.mock_exam_id = m.id),
    (select a.id from public.mock_attempts a where a.mock_exam_id = m.id and a.student_id = auth.uid() and a.status = 'in_progress'),
    la.id, la.score, la.max_score, la.submitted_at
  from public.mock_exams m
  left join lateral (
    select a.id, a.score, a.max_score, a.submitted_at from public.mock_attempts a
    where a.mock_exam_id = m.id and a.student_id = auth.uid() and a.status = 'submitted'
    order by a.submitted_at desc limit 1
  ) la on true
  where m.status = 'published'
    and public.my_role() = 'student'
    and (m.year_group is null or m.year_group <= (select year_group from public.student_profiles where id = auth.uid()))
  order by m.published_at desc;
$$;

-- Starts a sitting, or returns the one already open.
create function public.start_mock(p_mock uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
  m public.mock_exams;
  v_open public.mock_attempts;
  v_ids uuid[];
  v_max integer;
  v_id uuid;
begin
  select * into m from public.mock_exams where id = p_mock and status = 'published';
  if m.id is null or (m.year_group is not null and m.year_group > (select year_group from public.student_profiles where id = v_student)) then
    raise exception 'That mock exam isn''t available.' using errcode = 'P0002';
  end if;

  select * into v_open from public.mock_attempts where mock_exam_id = m.id and student_id = v_student and status = 'in_progress';
  if v_open.id is not null then
    if now() <= v_open.deadline + interval '15 seconds' then
      return v_open.id;
    end if;
    perform public.mark_mock_attempt(v_open.id);
  end if;

  if (select count(*) from public.mock_attempts where student_id = v_student and started_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s plenty of mock exams for one day! Try again tomorrow.' using errcode = '54000';
  end if;

  select array_agg(q.id order by mq.position), sum(q.marks)
  into v_ids, v_max
  from public.mock_exam_questions mq join public.questions q on q.id = mq.question_id
  where mq.mock_exam_id = m.id and q.status in ('approved', 'published');
  if v_ids is null then
    raise exception 'That mock exam isn''t available.' using errcode = 'P0002';
  end if;

  insert into public.mock_attempts (mock_exam_id, student_id, question_ids, deadline, question_count, max_score)
  values (m.id, v_student, v_ids, now() + make_interval(mins => m.time_limit_minutes), cardinality(v_ids), v_max)
  returning id into v_id;
  return v_id;
end;
$$;

-- A sitting with its paper. Before submission: questions, the student's saved
-- answers and flags, never the correct answers. After: everything, plus
-- results by subject and by topic. Closes the sitting if time has run out.
create function public.get_mock_attempt(p_attempt uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.mock_attempts;
  v_done boolean;
  v_questions jsonb;
  v_by_subject jsonb;
  v_by_topic jsonb;
begin
  select * into v from public.mock_attempts where id = p_attempt;
  if v.id is null or not (v.student_id = auth.uid() or public.is_parent_of(v.student_id) or public.is_admin()) then
    raise exception 'Mock exam not found.' using errcode = 'P0002';
  end if;
  if v.status = 'in_progress' and now() > v.deadline + interval '15 seconds' then
    perform public.mark_mock_attempt(v.id);
    select * into v from public.mock_attempts where id = p_attempt;
  end if;
  v_done := v.status = 'submitted';

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id,
      'position', ord.pos,
      'type', q.type,
      'stem', q.stem,
      'diagramSvg', q.diagram_svg,
      'marks', q.marks,
      'subjectName', s.name,
      'topicName', t.name,
      'options', coalesce((
        select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body)
               order by case when q.type = 'multiple_choice' then md5(v.id::text || o.id::text) else lpad(o.sort_order::text, 4, '0') end)
        from public.answer_options o where o.question_id = q.id), '[]'::jsonb),
      'answer', case when a.question_id is null then null else jsonb_build_object(
        'selectedOptionId', a.selected_option_id,
        'selectedOptionBody', a.selected_option_body,
        'answerText', a.answer_text,
        'flagged', a.flagged,
        'isCorrect', case when v_done then a.is_correct end,
        'marksAwarded', case when v_done then a.marks_awarded end) end,
      'reveal', case when not v_done then null else jsonb_build_object(
        'correctOptionId', (select o.id from public.answer_options o where o.question_id = q.id and o.is_correct limit 1),
        'acceptedAnswers', to_jsonb(q.accepted_answers),
        'explanation', q.explanation) end
    ) order by ord.pos), '[]'::jsonb)
  into v_questions
  from unnest(v.question_ids) with ordinality as ord(qid, pos)
  join public.questions q on q.id = ord.qid
  join public.subjects s on s.id = q.subject_id
  join public.topics t on t.id = q.topic_id
  left join public.mock_answers a on a.attempt_id = v.id and a.question_id = q.id;

  if v_done then
    select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb) into v_by_subject from (
      select jsonb_build_object('name', s.name, 'themeKey', s.theme_key, 'total', count(*), 'correct', count(*) filter (where a.is_correct),
                                'score', coalesce(sum(a.marks_awarded), 0), 'maxScore', sum(q.marks)) x
      from unnest(v.question_ids) as u(qid)
      join public.questions q on q.id = u.qid join public.subjects s on s.id = q.subject_id
      left join public.mock_answers a on a.attempt_id = v.id and a.question_id = q.id
      group by s.name, s.theme_key) sub;
    select coalesce(jsonb_agg(x order by (x->>'correct')::numeric / (x->>'total')::numeric, x->>'name'), '[]'::jsonb) into v_by_topic from (
      select jsonb_build_object('topicId', t.id, 'name', t.name, 'subjectName', s.name, 'total', count(*), 'correct', count(*) filter (where a.is_correct)) x
      from unnest(v.question_ids) as u(qid)
      join public.questions q on q.id = u.qid join public.topics t on t.id = q.topic_id join public.subjects s on s.id = q.subject_id
      left join public.mock_answers a on a.attempt_id = v.id and a.question_id = q.id
      group by t.id, t.name, s.name) sub;
  end if;

  return jsonb_build_object(
    'id', v.id,
    'mockExamId', v.mock_exam_id,
    'studentId', v.student_id,
    'title', (select title from public.mock_exams where id = v.mock_exam_id),
    'instructions', (select instructions from public.mock_exams where id = v.mock_exam_id),
    'status', v.status,
    'startedAt', v.started_at,
    'deadline', v.deadline,
    'submittedAt', v.submitted_at,
    'questionCount', v.question_count,
    'answeredCount', v.answered_count,
    'correctCount', v.correct_count,
    'score', v.score,
    'maxScore', v.max_score,
    'questions', v_questions,
    'bySubject', v_by_subject,
    'byTopic', v_by_topic
  );
end;
$$;

-- Saves (or clears) an answer and the "mark for review" flag. Nothing is
-- marked until the paper is submitted. Answers can change until then.
create function public.save_mock_answer(
  p_attempt uuid,
  p_question uuid,
  p_option uuid default null,
  p_text text default null,
  p_flagged boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
  v public.mock_attempts;
  q public.questions;
  v_body text;
begin
  select * into v from public.mock_attempts where id = p_attempt and student_id = v_student for update;
  if v.id is null then
    raise exception 'Mock exam not found.' using errcode = 'P0002';
  end if;
  if v.status <> 'in_progress' then
    raise exception 'This mock exam has been handed in.' using errcode = '55000';
  end if;
  if now() > v.deadline + interval '15 seconds' then
    perform public.mark_mock_attempt(v.id);
    return jsonb_build_object('timeUp', true);
  end if;
  if not (p_question = any (v.question_ids)) then
    raise exception 'That question isn''t part of this exam.' using errcode = '22023';
  end if;
  select * into q from public.questions where id = p_question;

  if p_option is not null then
    if q.type not in ('multiple_choice', 'true_false', 'visual') then
      raise exception 'Type your answer for this question.' using errcode = '22023';
    end if;
    select body into v_body from public.answer_options where id = p_option and question_id = q.id;
    if v_body is null then
      raise exception 'This question was just updated. Reload the page to see the latest version.' using errcode = '22023';
    end if;
  end if;
  if p_text is not null and char_length(p_text) > 200 then
    raise exception 'Keep your answer under 200 characters.' using errcode = '22023';
  end if;

  insert into public.mock_answers as a (attempt_id, question_id, student_id, selected_option_id, selected_option_body, answer_text, flagged, updated_at)
  values (v.id, q.id, v_student, p_option, v_body, nullif(btrim(coalesce(p_text, '')), ''), coalesce(p_flagged, false), now())
  on conflict (attempt_id, question_id) do update
  set selected_option_id = excluded.selected_option_id, selected_option_body = excluded.selected_option_body,
      answer_text = excluded.answer_text, flagged = excluded.flagged, updated_at = now();

  return jsonb_build_object('timeUp', false, 'saved', true);
end;
$$;

-- Hands the paper in and marks it.
create function public.submit_mock(p_attempt uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := public.require_student();
begin
  if not exists (select 1 from public.mock_attempts where id = p_attempt and student_id = v_student) then
    raise exception 'Mock exam not found.' using errcode = 'P0002';
  end if;
  perform public.mark_mock_attempt(p_attempt);
end;
$$;

-- Admin helpers that keep positions 1..n in one transaction. They run as the
-- caller, so the admin-only policies and the draft-only trigger still apply.
create function public.move_mock_question(p_mock uuid, p_question uuid, p_offset integer)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_pos smallint;
  v_other uuid;
begin
  select position into v_pos from public.mock_exam_questions where mock_exam_id = p_mock and question_id = p_question;
  if v_pos is null then raise exception 'That question isn''t in this mock.' using errcode = 'P0002'; end if;
  select question_id into v_other from public.mock_exam_questions where mock_exam_id = p_mock and position = v_pos + p_offset;
  if v_other is null then return; end if;
  update public.mock_exam_questions set position = v_pos where mock_exam_id = p_mock and question_id = v_other;
  update public.mock_exam_questions set position = v_pos + p_offset where mock_exam_id = p_mock and question_id = p_question;
end;
$$;

create function public.remove_mock_question(p_mock uuid, p_question uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_pos smallint;
begin
  delete from public.mock_exam_questions where mock_exam_id = p_mock and question_id = p_question returning position into v_pos;
  if v_pos is null then return; end if;
  update public.mock_exam_questions set position = position - 1 where mock_exam_id = p_mock and position > v_pos;
end;
$$;

-- Appends questions in the order given, skipping ones already in the mock.
create function public.add_mock_questions(p_mock uuid, p_questions uuid[])
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_next smallint;
  v_q uuid;
  v_added integer := 0;
begin
  select coalesce(max(position), 0) + 1 into v_next from public.mock_exam_questions where mock_exam_id = p_mock;
  foreach v_q in array p_questions loop
    if not exists (select 1 from public.mock_exam_questions where mock_exam_id = p_mock and question_id = v_q) then
      insert into public.mock_exam_questions (mock_exam_id, question_id, position) values (p_mock, v_q, v_next);
      v_next := v_next + 1;
      v_added := v_added + 1;
    end if;
  end loop;
  return v_added;
end;
$$;

revoke all on function public.move_mock_question(uuid, uuid, integer) from public, anon;
revoke all on function public.remove_mock_question(uuid, uuid) from public, anon;
revoke all on function public.add_mock_questions(uuid, uuid[]) from public, anon;
grant execute on function public.move_mock_question(uuid, uuid, integer) to authenticated;
grant execute on function public.remove_mock_question(uuid, uuid) to authenticated;
grant execute on function public.add_mock_questions(uuid, uuid[]) to authenticated;

revoke all on function public.mark_mock_attempt(uuid) from public, anon, authenticated;
revoke all on function public.mock_exam_questions_check() from public, anon, authenticated;
revoke all on function public.available_mocks() from public, anon;
revoke all on function public.start_mock(uuid) from public, anon;
revoke all on function public.get_mock_attempt(uuid) from public, anon;
revoke all on function public.save_mock_answer(uuid, uuid, uuid, text, boolean) from public, anon;
revoke all on function public.submit_mock(uuid) from public, anon;
grant execute on function public.available_mocks() to authenticated;
grant execute on function public.start_mock(uuid) to authenticated;
grant execute on function public.get_mock_attempt(uuid) to authenticated;
grant execute on function public.save_mock_answer(uuid, uuid, uuid, text, boolean) to authenticated;
grant execute on function public.submit_mock(uuid) to authenticated;
