-- =====================================================================
-- Elevate · Migration 0004 · Question bank
-- =====================================================================
-- The shared, reusable question bank (spec §5, §12, §13). Questions are
-- written once (by an admin now, by the Claude pipeline in Phase 7),
-- reviewed, and reused by every student. Student answers will live in their
-- own tables (Phase 8); questions are never copied per student.
--
-- Lifecycle (spec §13), enforced by a trigger on every status change:
--   draft → ai_validated → pending_review → approved → published → archived
--   plus `rejected` (a reviewer turned it down; can be restored to draft).
--   Only `published` questions will be served to students (Phase 8).
--
-- Integrity
--   * A question cannot be approved or published while incomplete (e.g. a
--     multiple-choice question without exactly one correct option). Checked
--     at commit time, so options can be edited in the same transaction.
--   * Exact duplicates (same type, wording, options and answers) are blocked
--     per topic among live questions; near-duplicates are reported by
--     find_similar_questions() using pg_trgm.
--   * Questions are never hard-deleted once they leave draft: archive them.
--
-- Access
--   * Admins only, through RLS on their own session. Students and parents
--     cannot read this table at all: answers and explanations must not reach
--     the browser before a student answers. Phase 8 adds a function that
--     serves published questions without their answers.
--   * Writes go through save_question() and set_question_status(), which
--     keep a question, its options, tags and review history consistent in a
--     single transaction.
-- =====================================================================

begin;

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Types
-- ---------------------------------------------------------------------
create type public.question_status as enum
  ('draft', 'ai_validated', 'pending_review', 'approved', 'published', 'rejected', 'archived');

create type public.question_type as enum
  ('multiple_choice', 'true_false', 'numerical', 'text', 'sequence', 'visual');

create type public.question_difficulty as enum ('foundation', 'intermediate', 'advanced');

create type public.question_source as enum ('manual', 'ai');

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table public.questions (
  id                 uuid primary key default gen_random_uuid(),
  -- subject_id is copied from the topic by a trigger, for fast filtering.
  subject_id         uuid not null references public.subjects (id) on delete restrict,
  topic_id           uuid not null references public.topics (id) on delete restrict,
  subtopic_id        uuid references public.subtopics (id) on delete set null,
  type               public.question_type not null,
  difficulty         public.question_difficulty not null,
  status             public.question_status not null default 'draft',
  source             public.question_source not null default 'manual',
  -- Markdown, rendered without raw HTML.
  stem               text not null check (char_length(stem) between 5 and 2000),
  -- Visual questions: an SVG drawing. Rendered only as an <img> (data URI),
  -- where browsers never run scripts or load external resources.
  diagram_svg        text check (diagram_svg is null or (char_length(diagram_svg) <= 20000 and diagram_svg ~* '^\s*<svg[\s>]')),
  -- numerical / text / sequence: every accepted answer (first = canonical).
  accepted_answers   text[] not null default '{}' check (cardinality(accepted_answers) <= 10),
  explanation        text not null default '' check (char_length(explanation) <= 4000),
  marks              smallint not null default 1 check (marks between 1 and 10),
  estimated_seconds  smallint not null default 60 check (estimated_seconds between 10 and 900),
  learning_objective text check (char_length(learning_objective) <= 200),
  -- Target school year (UK Year 3–6, ages 7–11); null = any.
  year_group         smallint check (year_group between 3 and 6),
  content_hash       text not null,
  -- Phase 7 links AI-generated questions to their generation job.
  generation_job_id  uuid,
  -- Results of automated checks (deterministic + AI review) for the reviewer.
  validation         jsonb,
  created_by         uuid references public.profiles (id) on delete set null,
  reviewed_by        uuid references public.profiles (id) on delete set null,
  reviewed_at        timestamptz,
  published_at       timestamptz,
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index questions_topic_idx    on public.questions (topic_id, status, difficulty);
create index questions_subject_idx  on public.questions (subject_id, status);
create index questions_status_idx   on public.questions (status, updated_at desc);
create index questions_stem_trgm    on public.questions using gin (stem extensions.gin_trgm_ops);
-- Exact duplicates are blocked among live questions of the same topic.
create unique index questions_unique_content on public.questions (topic_id, content_hash)
  where status not in ('rejected', 'archived');

create table public.answer_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 300),
  is_correct  boolean not null default false,
  sort_order  smallint not null,
  unique (question_id, sort_order)
);
-- "Check that answer options are not duplicated" (spec §5B).
create unique index answer_options_unique_body on public.answer_options (question_id, lower(btrim(body)));

create table public.question_tags (
  question_id uuid not null references public.questions (id) on delete cascade,
  tag         text not null check (tag ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(tag) <= 40),
  primary key (question_id, tag)
);
create index question_tags_tag_idx on public.question_tags (tag);

-- Append-only review trail: every creation, edit and status change.
create table public.question_reviews (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  reviewer_id uuid references public.profiles (id) on delete set null,
  action      text not null check (action in
    ('create', 'edit', 'validate', 'submit', 'approve', 'reject', 'publish', 'unpublish', 'archive', 'restore', 'return_to_draft')),
  from_status public.question_status,
  to_status   public.question_status not null,
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);
create index question_reviews_question_idx on public.question_reviews (question_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3. Lifecycle and integrity
-- ---------------------------------------------------------------------

-- Allowed status changes. Everything else is refused.
create function public.question_transition_allowed(p_from public.question_status, p_to public.question_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_from = p_to or (p_from::text, p_to::text) in (
    ('draft',          'ai_validated'),
    ('draft',          'pending_review'),
    ('draft',          'archived'),
    ('ai_validated',   'pending_review'),
    ('ai_validated',   'draft'),
    ('ai_validated',   'rejected'),
    ('pending_review', 'approved'),
    ('pending_review', 'rejected'),
    ('pending_review', 'draft'),
    ('approved',       'published'),
    ('approved',       'pending_review'),
    ('approved',       'archived'),
    ('published',      'approved'),
    ('published',      'archived'),
    ('rejected',       'draft'),
    ('rejected',       'archived'),
    ('archived',       'draft')
  );
$$;

create function public.questions_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject uuid;
begin
  select subject_id into v_subject from public.topics where id = new.topic_id;
  if v_subject is null then
    raise exception 'Unknown topic' using errcode = '23503';
  end if;
  new.subject_id := v_subject;

  if new.subtopic_id is not null and not exists (
    select 1 from public.subtopics where id = new.subtopic_id and topic_id = new.topic_id
  ) then
    raise exception 'The subtopic does not belong to this topic' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'ai_validated', 'pending_review') then
      raise exception 'New questions start as draft, ai_validated or pending_review' using errcode = '23514';
    end if;
  elsif new.status is distinct from old.status then
    if not public.question_transition_allowed(old.status, new.status) then
      raise exception 'A question cannot move from % to %', old.status, new.status using errcode = '23514';
    end if;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := now();
  end if;
  new.archived_at := case when new.status = 'archived' then coalesce(new.archived_at, now()) else null end;
  new.updated_at := now();
  return new;
end;
$$;

create trigger questions_before_write
  before insert or update on public.questions
  for each row execute function public.questions_before_write();

-- What would stop a question being approved or published. Empty = ready.
create function public.question_problems(p_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q          public.questions;
  n_options  int;
  n_correct  int;
  problems   text[] := '{}';
begin
  select * into q from public.questions where id = p_id;
  if not found then
    return problems;
  end if;
  select count(*), count(*) filter (where is_correct) into n_options, n_correct
  from public.answer_options where question_id = p_id;

  if char_length(btrim(q.explanation)) < 10 then
    problems := array_append(problems, 'explanation_missing');
  end if;

  if q.type in ('multiple_choice', 'visual') then
    if n_options not between 2 and 6 then problems := array_append(problems, 'options_count'); end if;
    if n_correct <> 1 then problems := array_append(problems, 'one_correct_option'); end if;
    if q.type = 'visual' and q.diagram_svg is null then problems := array_append(problems, 'diagram_missing'); end if;
  elsif q.type = 'true_false' then
    if n_options <> 2 or n_correct <> 1 or exists (
      select 1 from public.answer_options where question_id = p_id and lower(btrim(body)) not in ('true', 'false')
    ) then
      problems := array_append(problems, 'true_false_options');
    end if;
  else
    if n_options > 0 then problems := array_append(problems, 'unexpected_options'); end if;
    if cardinality(q.accepted_answers) = 0
       or exists (select 1 from unnest(q.accepted_answers) a where btrim(a) = '') then
      problems := array_append(problems, 'answer_missing');
    end if;
    if q.type = 'numerical' and exists (
      select 1 from unnest(q.accepted_answers) a where btrim(a) !~ '^-?[0-9]+(\.[0-9]+)?$'
    ) then
      problems := array_append(problems, 'answer_not_numeric');
    end if;
  end if;
  return problems;
end;
$$;

-- Runs at commit, after the question and its options have all been written.
create function public.assert_question_ready(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status   public.question_status;
  v_problems text[];
begin
  select status into v_status from public.questions where id = p_id;
  if v_status in ('approved', 'published') then
    v_problems := public.question_problems(p_id);
    if cardinality(v_problems) > 0 then
      raise exception 'Question is not ready to be %: %', v_status, array_to_string(v_problems, ', ')
        using errcode = '23514';
    end if;
  end if;
end;
$$;

create function public.questions_check_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_question_ready(new.id);
  return null;
end;
$$;

create function public.answer_options_check_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.assert_question_ready(old.question_id);
  else
    perform public.assert_question_ready(new.question_id);
  end if;
  return null;
end;
$$;

create constraint trigger questions_ready
  after insert or update on public.questions
  deferrable initially deferred
  for each row execute function public.questions_check_ready();

create constraint trigger answer_options_ready
  after insert or update or delete on public.answer_options
  deferrable initially deferred
  for each row execute function public.answer_options_check_ready();

-- ---------------------------------------------------------------------
-- 4. Write API (security invoker: RLS still applies to every row)
-- ---------------------------------------------------------------------

create function public.normalize_text(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;

-- Creates or updates a question with its options and tags in one transaction.
-- p: { id?, topic_id, subtopic_id?, type, difficulty, stem, diagram_svg?,
--      accepted_answers[], explanation, marks, estimated_seconds,
--      learning_objective?, year_group?, source?, status?, generation_job_id?,
--      validation?, options: [{ body, is_correct }], tags: [text], note? }
-- Status is only honoured on insert; use set_question_status() afterwards.
create function public.save_question(p jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id       uuid := nullif(p ->> 'id', '')::uuid;
  v_old      public.question_status;
  v_new      public.question_status;
  v_type     public.question_type := (p ->> 'type')::public.question_type;
  v_answers  text[];
  v_options  jsonb := coalesce(p -> 'options', '[]'::jsonb);
  v_hash     text;
  opt        jsonb;
  i          int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit questions' using errcode = '42501';
  end if;
  if jsonb_typeof(v_options) <> 'array' or jsonb_array_length(v_options) > 6 then
    raise exception 'A question has at most 6 options' using errcode = '22023';
  end if;

  select coalesce(array_agg(btrim(a)), '{}') into v_answers
  from jsonb_array_elements_text(coalesce(p -> 'accepted_answers', '[]'::jsonb)) a
  where btrim(a) <> '';

  -- Same type + wording + options + answers = the same question.
  select md5(concat_ws('|',
    v_type::text,
    public.normalize_text(p ->> 'stem'),
    (select string_agg(public.normalize_text(o ->> 'body'), '¦' order by public.normalize_text(o ->> 'body'))
       from jsonb_array_elements(v_options) o),
    (select string_agg(public.normalize_text(a), '¦' order by public.normalize_text(a)) from unnest(v_answers) a)
  )) into v_hash;

  if v_id is null then
    insert into public.questions (
      topic_id, subtopic_id, type, difficulty, status, source, stem, diagram_svg, accepted_answers,
      explanation, marks, estimated_seconds, learning_objective, year_group, content_hash,
      generation_job_id, validation, created_by
    ) values (
      (p ->> 'topic_id')::uuid, nullif(p ->> 'subtopic_id', '')::uuid, v_type,
      (p ->> 'difficulty')::public.question_difficulty,
      coalesce(nullif(p ->> 'status', '')::public.question_status, 'draft'),
      coalesce(nullif(p ->> 'source', '')::public.question_source, 'manual'),
      btrim(p ->> 'stem'), nullif(btrim(p ->> 'diagram_svg'), ''), v_answers,
      coalesce(btrim(p ->> 'explanation'), ''),
      coalesce((p ->> 'marks')::smallint, 1), coalesce((p ->> 'estimated_seconds')::smallint, 60),
      nullif(btrim(p ->> 'learning_objective'), ''), nullif(p ->> 'year_group', '')::smallint, v_hash,
      nullif(p ->> 'generation_job_id', '')::uuid, p -> 'validation', auth.uid()
    )
    returning id, status into v_id, v_new;
    v_old := null;
  else
    select status into v_old from public.questions where id = v_id for update;
    if not found then
      raise exception 'Question not found' using errcode = 'P0002';
    end if;
    update public.questions set
      topic_id = (p ->> 'topic_id')::uuid,
      subtopic_id = nullif(p ->> 'subtopic_id', '')::uuid,
      type = v_type,
      difficulty = (p ->> 'difficulty')::public.question_difficulty,
      stem = btrim(p ->> 'stem'),
      diagram_svg = nullif(btrim(p ->> 'diagram_svg'), ''),
      accepted_answers = v_answers,
      explanation = coalesce(btrim(p ->> 'explanation'), ''),
      marks = coalesce((p ->> 'marks')::smallint, 1),
      estimated_seconds = coalesce((p ->> 'estimated_seconds')::smallint, 60),
      learning_objective = nullif(btrim(p ->> 'learning_objective'), ''),
      year_group = nullif(p ->> 'year_group', '')::smallint,
      content_hash = v_hash,
      validation = coalesce(p -> 'validation', validation)
    where id = v_id
    returning status into v_new;
    delete from public.answer_options where question_id = v_id;
    delete from public.question_tags where question_id = v_id;
  end if;

  for opt in select * from jsonb_array_elements(v_options) loop
    i := i + 1;
    insert into public.answer_options (question_id, body, is_correct, sort_order)
    values (v_id, btrim(opt ->> 'body'), coalesce((opt ->> 'is_correct')::boolean, false), i);
  end loop;

  insert into public.question_tags (question_id, tag)
  select distinct v_id, lower(btrim(t))
  from jsonb_array_elements_text(coalesce(p -> 'tags', '[]'::jsonb)) t
  where btrim(t) <> '';

  insert into public.question_reviews (question_id, reviewer_id, action, from_status, to_status, note)
  values (v_id, auth.uid(), case when v_old is null then 'create' else 'edit' end, v_old, v_new,
          nullif(btrim(p ->> 'note'), ''));

  return v_id;
end;
$$;

-- Moves a question through the lifecycle and records who did it and why.
create function public.set_question_status(p_id uuid, p_to public.question_status, p_note text default null)
returns public.question_status
language plpgsql
set search_path = ''
as $$
declare
  v_from   public.question_status;
  v_action text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can review questions' using errcode = '42501';
  end if;
  select status into v_from from public.questions where id = p_id for update;
  if not found then
    raise exception 'Question not found' using errcode = 'P0002';
  end if;
  if v_from = p_to then
    return p_to;
  end if;
  if p_to = 'rejected' and char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Give a reason when rejecting a question' using errcode = '22023';
  end if;

  v_action := case p_to
    when 'ai_validated'   then 'validate'
    when 'pending_review' then 'submit'
    when 'approved'       then case when v_from = 'published' then 'unpublish' else 'approve' end
    when 'published'      then 'publish'
    when 'rejected'       then 'reject'
    when 'archived'       then 'archive'
    when 'draft'          then case when v_from in ('archived', 'rejected') then 'restore' else 'return_to_draft' end
  end;

  update public.questions set
    status = p_to,
    reviewed_by = case when p_to in ('approved', 'rejected') then auth.uid() else reviewed_by end,
    reviewed_at = case when p_to in ('approved', 'rejected') then now() else reviewed_at end
  where id = p_id;

  insert into public.question_reviews (question_id, reviewer_id, action, from_status, to_status, note)
  values (p_id, auth.uid(), v_action, v_from, p_to, nullif(btrim(p_note), ''));
  return p_to;
end;
$$;

-- Near-duplicates in the same topic (spec §5B step 7). Used by the editor
-- now and by the generation pipeline in Phase 7.
create function public.find_similar_questions(
  p_topic_id uuid, p_stem text, p_exclude uuid default null, p_threshold real default 0.5
)
returns table (id uuid, stem text, status public.question_status, similarity real)
language sql
stable
set search_path = ''
as $$
  select q.id, q.stem, q.status, extensions.similarity(q.stem, p_stem) as similarity
  from public.questions q
  where q.topic_id = p_topic_id
    and q.status not in ('rejected', 'archived')
    and (p_exclude is null or q.id <> p_exclude)
    and extensions.similarity(q.stem, p_stem) >= p_threshold
  order by similarity desc
  limit 5;
$$;

-- Coverage per topic (spec §5D). security_invoker: RLS of the caller applies.
create view public.question_inventory with (security_invoker = true) as
select
  s.id   as subject_id,
  s.name as subject_name,
  s.sort_order as subject_order,
  t.id   as topic_id,
  t.name as topic_name,
  t.sort_order as topic_order,
  t.is_active and s.is_active as is_active,
  count(q.id) filter (where q.status = 'published')                                  as published,
  count(q.id) filter (where q.status = 'published' and q.difficulty = 'foundation')   as published_foundation,
  count(q.id) filter (where q.status = 'published' and q.difficulty = 'intermediate') as published_intermediate,
  count(q.id) filter (where q.status = 'published' and q.difficulty = 'advanced')     as published_advanced,
  count(q.id) filter (where q.status = 'approved')                                   as approved,
  count(q.id) filter (where q.status in ('draft', 'ai_validated', 'pending_review'))  as in_review,
  count(q.id) filter (where q.status = 'rejected')                                   as rejected
from public.topics t
join public.subjects s on s.id = t.subject_id
left join public.questions q on q.topic_id = t.id
group by s.id, t.id;

-- ---------------------------------------------------------------------
-- 5. Grants + Row Level Security: admins only
-- ---------------------------------------------------------------------
revoke all on public.questions, public.answer_options, public.question_tags, public.question_reviews,
  public.question_inventory from anon, authenticated;
grant all on public.questions, public.answer_options, public.question_tags, public.question_reviews,
  public.question_inventory to service_role;
grant select, insert, update, delete on public.questions, public.answer_options, public.question_tags to authenticated;
grant select, insert on public.question_reviews to authenticated;   -- append-only
grant select on public.question_inventory to authenticated;           -- RLS of the caller applies

alter table public.questions        enable row level security;
alter table public.answer_options   enable row level security;
alter table public.question_tags    enable row level security;
alter table public.question_reviews enable row level security;

create policy "questions: admin read"   on public.questions for select to authenticated using (public.is_admin());
create policy "questions: admin insert" on public.questions for insert to authenticated with check (public.is_admin());
create policy "questions: admin update" on public.questions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- Only never-reviewed drafts can be deleted; everything else is archived.
create policy "questions: admin delete drafts" on public.questions for delete to authenticated
  using (public.is_admin() and status = 'draft');

create policy "answer_options: admin" on public.answer_options for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "question_tags: admin"  on public.question_tags  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "question_reviews: admin read"   on public.question_reviews for select to authenticated using (public.is_admin());
create policy "question_reviews: admin insert" on public.question_reviews for insert to authenticated
  with check (public.is_admin() and reviewer_id = auth.uid());

-- Functions: internal helpers are not callable by clients.
revoke all on function public.question_problems(uuid) from public, anon, authenticated;
revoke all on function public.questions_before_write() from public, anon, authenticated;
revoke all on function public.questions_check_ready() from public, anon, authenticated;
revoke all on function public.answer_options_check_ready() from public, anon, authenticated;
revoke all on function public.assert_question_ready(uuid) from public, anon, authenticated;
revoke all on function public.save_question(jsonb) from public, anon;
revoke all on function public.set_question_status(uuid, public.question_status, text) from public, anon;
revoke all on function public.find_similar_questions(uuid, text, uuid, real) from public, anon;
grant execute on function public.save_question(jsonb) to authenticated;
grant execute on function public.set_question_status(uuid, public.question_status, text) to authenticated;
grant execute on function public.find_similar_questions(uuid, text, uuid, real) to authenticated;

commit;
