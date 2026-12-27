-- =====================================================================
-- Elevate · Migration 0003 · Curriculum: subjects, topics, subtopics, lessons
-- =====================================================================
-- Admin-configurable taxonomy (spec §4: "Make the subject and topic structure
-- configurable through the admin panel") and lessons written by admins.
--
-- Access
--   * Signed-in users read ACTIVE subjects/topics/subtopics and PUBLISHED lessons.
--   * Admins read everything and are the only ones who can write, enforced by
--     RLS on their own session (is_admin()), not by the secret key.
--   * Signed-out visitors read nothing.
-- Deletes are restricted while children exist (a subject with topics, a topic
-- with lessons); hide items with is_active = false instead.
-- Section 4 seeds the four 11+ subjects and the topics listed in the spec.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table public.subjects (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name        text not null check (char_length(name) between 1 and 60),
  description text check (char_length(description) <= 300),
  -- Visual identity key used by the UI (colour + icon). Unknown keys fall back to a neutral theme.
  theme_key   text not null default 'default' check (theme_key in ('maths', 'english', 'verbal', 'nonverbal', 'default')),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.topics (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete restrict,
  slug        text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name        text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 300),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (subject_id, slug)
);
create index topics_subject_idx on public.topics (subject_id, sort_order);

create table public.subtopics (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references public.topics (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (topic_id, name)
);
create index subtopics_topic_idx on public.subtopics (topic_id, sort_order);

create type public.lesson_status as enum ('draft', 'published');

create table public.lessons (
  id                uuid primary key default gen_random_uuid(),
  topic_id          uuid not null references public.topics (id) on delete restrict,
  subtopic_id       uuid references public.subtopics (id) on delete set null,
  title             text not null check (char_length(title) between 1 and 120),
  summary           text check (char_length(summary) <= 300),
  -- Markdown. Rendered without raw HTML.
  body_md           text not null default '' check (char_length(body_md) <= 50000),
  estimated_minutes smallint not null default 10 check (estimated_minutes between 1 and 120),
  sort_order        integer not null default 0,
  status            public.lesson_status not null default 'draft',
  published_at      timestamptz,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index lessons_topic_idx on public.lessons (topic_id, sort_order);

create trigger subjects_updated_at  before update on public.subjects  for each row execute function public.set_updated_at();
create trigger topics_updated_at    before update on public.topics    for each row execute function public.set_updated_at();
create trigger subtopics_updated_at before update on public.subtopics for each row execute function public.set_updated_at();
create trigger lessons_updated_at   before update on public.lessons   for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. Grants + Row Level Security
-- ---------------------------------------------------------------------
revoke all on public.subjects, public.topics, public.subtopics, public.lessons from anon, authenticated;
grant all on public.subjects, public.topics, public.subtopics, public.lessons to service_role;
grant select, insert, update, delete on public.subjects, public.topics, public.subtopics, public.lessons to authenticated;

alter table public.subjects  enable row level security;
alter table public.topics    enable row level security;
alter table public.subtopics enable row level security;
alter table public.lessons   enable row level security;

-- Read: active items (and published lessons) for everyone signed in; all for admins.
create policy "subjects: read active or admin" on public.subjects for select to authenticated
  using (is_active or public.is_admin());

create policy "topics: read active or admin" on public.topics for select to authenticated
  using (
    public.is_admin()
    or (is_active and exists (select 1 from public.subjects s where s.id = subject_id and s.is_active))
  );

create policy "subtopics: read active or admin" on public.subtopics for select to authenticated
  using (
    public.is_admin()
    or (is_active and exists (
      select 1 from public.topics t join public.subjects s on s.id = t.subject_id
      where t.id = topic_id and t.is_active and s.is_active))
  );

create policy "lessons: read published or admin" on public.lessons for select to authenticated
  using (
    public.is_admin()
    or (status = 'published' and exists (
      select 1 from public.topics t join public.subjects s on s.id = t.subject_id
      where t.id = topic_id and t.is_active and s.is_active))
  );

-- Write: admins only.
create policy "subjects: admin write"  on public.subjects  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "topics: admin write"    on public.topics    for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "subtopics: admin write" on public.subtopics for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lessons: admin write"   on public.lessons   for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. Seed: the four 11+ subjects and the topics listed in the spec
-- ---------------------------------------------------------------------
insert into public.subjects (slug, name, description, theme_key, sort_order) values
  ('maths',       'Mathematics',          'Number skills through to multi-step problem solving.',      'maths',     1),
  ('english',     'English',              'Reading with understanding and writing with precision.',    'english',   2),
  ('verbal',      'Verbal Reasoning',     'Spotting patterns and logic in words, letters and numbers.', 'verbal',    3),
  ('non-verbal',  'Non-Verbal Reasoning', 'Thinking visually about shapes, space and sequences.',      'nonverbal', 4)
on conflict (slug) do nothing;

insert into public.topics (subject_id, slug, name, sort_order)
select s.id, t.slug, t.name, t.ord
from (values
  ('maths', 'number-operations', 'Number operations', 1),
  ('maths', 'fractions', 'Fractions', 2),
  ('maths', 'decimals', 'Decimals', 3),
  ('maths', 'percentages', 'Percentages', 4),
  ('maths', 'ratio', 'Ratio', 5),
  ('maths', 'algebra', 'Algebra', 6),
  ('maths', 'geometry', 'Geometry', 7),
  ('maths', 'measurement', 'Measurement', 8),
  ('maths', 'time', 'Time', 9),
  ('maths', 'word-problems', 'Word problems', 10),
  ('maths', 'sequences', 'Sequences', 11),
  ('maths', 'problem-solving', 'Problem-solving', 12),
  ('english', 'reading-comprehension', 'Reading comprehension', 1),
  ('english', 'grammar', 'Grammar', 2),
  ('english', 'vocabulary', 'Vocabulary', 3),
  ('english', 'spelling', 'Spelling', 4),
  ('english', 'punctuation', 'Punctuation', 5),
  ('english', 'sentence-structure', 'Sentence structure', 6),
  ('english', 'synonyms-and-antonyms', 'Synonyms and antonyms', 7),
  ('english', 'cloze-exercises', 'Cloze exercises', 8),
  ('verbal', 'word-relationships', 'Word relationships', 1),
  ('verbal', 'letter-sequences', 'Letter sequences', 2),
  ('verbal', 'number-sequences', 'Number sequences', 3),
  ('verbal', 'codes', 'Codes', 4),
  ('verbal', 'word-patterns', 'Word patterns', 5),
  ('verbal', 'logical-reasoning', 'Logical reasoning', 6),
  ('verbal', 'word-classification', 'Word classification', 7),
  ('non-verbal', 'shape-patterns', 'Shape patterns', 1),
  ('non-verbal', 'sequences', 'Sequences', 2),
  ('non-verbal', 'matrices', 'Matrices', 3),
  ('non-verbal', 'odd-one-out', 'Odd one out', 4),
  ('non-verbal', 'rotations', 'Rotations', 5),
  ('non-verbal', 'reflections', 'Reflections', 6),
  ('non-verbal', 'spatial-reasoning', 'Spatial reasoning', 7)
) as t (subject_slug, slug, name, ord)
join public.subjects s on s.slug = t.subject_slug
on conflict (subject_id, slug) do nothing;

commit;
