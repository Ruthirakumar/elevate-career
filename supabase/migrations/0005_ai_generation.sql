-- =====================================================================
-- Elevate · Migration 0005 · AI generation: settings, jobs, usage log
-- =====================================================================
-- Claude writes questions and lessons in advance (spec §5A, §6); everything
-- it produces is reviewed before students see it.
--
--   ai_settings        one row: on/off switch, monthly budget, per-job limit,
--                      model and its prices (editable, from the official
--                      pricing page, rather than hard-coded).
--   generation_jobs    a request to generate N questions or lessons. Worked
--                      in small batches; a lease stops two browser tabs (or a
--                      double click) running the same batch twice.
--   ai_usage_logs      append-only: every Claude call, its tokens and cost,
--                      including failed calls (they are billed too).
--
-- Access: admins only. Usage logs are written by the server with the secret
-- key; admins can read them but nobody can edit or delete them.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Settings (exactly one row)
-- ---------------------------------------------------------------------
create table public.ai_settings (
  id                        boolean primary key default true check (id),
  generation_enabled        boolean not null default true,
  monthly_budget_usd        numeric(10, 2) not null default 20 check (monthly_budget_usd between 0 and 100000),
  max_items_per_job         smallint not null default 100 check (max_items_per_job between 1 and 500),
  -- Independent answer check: a second call answers each question without the key.
  cross_check_enabled       boolean not null default true,
  model                     text not null default 'claude-opus-5-6' check (model ~ '^[a-z0-9.-]{3,60}$'),
  -- USD per million tokens. Keep in step with https://platform.claude.com/docs/en/about-claude/pricing
  input_usd_per_mtok        numeric(10, 4) not null default 4     check (input_usd_per_mtok >= 0),
  output_usd_per_mtok       numeric(10, 4) not null default 20    check (output_usd_per_mtok >= 0),
  cache_read_usd_per_mtok   numeric(10, 4) not null default 0.20  check (cache_read_usd_per_mtok >= 0),
  cache_write_usd_per_mtok  numeric(10, 4) not null default 5     check (cache_write_usd_per_mtok >= 0),
  prices_checked_on         date not null default '2026-12-27',
  updated_by                uuid references public.profiles (id) on delete set null,
  updated_at                timestamptz not null default now()
);
insert into public.ai_settings default values;
create trigger ai_settings_updated_at before update on public.ai_settings for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. Jobs
-- ---------------------------------------------------------------------
create type public.generation_kind as enum ('questions', 'lessons');
create type public.generation_status as enum ('queued', 'running', 'completed', 'failed', 'cancelled');

create table public.generation_jobs (
  id               uuid primary key default gen_random_uuid(),
  kind             public.generation_kind not null,
  status           public.generation_status not null default 'queued',
  requested_by     uuid references public.profiles (id) on delete set null,
  subject_id       uuid not null references public.subjects (id) on delete restrict,
  topic_id         uuid not null references public.topics (id) on delete restrict,
  subtopic_id      uuid references public.subtopics (id) on delete set null,
  -- What was asked for: difficulty, type, marks, year group, notes, … (validated by the app).
  params           jsonb not null default '{}'::jsonb,
  requested_count  smallint not null check (requested_count between 1 and 500),
  -- Progress
  attempted_count  smallint not null default 0,   -- items asked of Claude so far
  produced_count   smallint not null default 0,   -- items saved (validated or flagged)
  validated_count  smallint not null default 0,   -- saved as ai_validated (passed every check)
  flagged_count    smallint not null default 0,   -- saved as draft with problems listed
  skipped_count    smallint not null default 0,   -- unusable or exact duplicates, not saved
  batches_done     smallint not null default 0,
  failed_batches   smallint not null default 0,
  estimated_cost_usd numeric(10, 4) not null default 0,
  cost_usd         numeric(10, 4) not null default 0,
  input_tokens     integer not null default 0,
  output_tokens    integer not null default 0,
  last_error       text check (char_length(last_error) <= 500),
  lease_until      timestamptz,
  started_at       timestamptz,
  finished_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index generation_jobs_recent_idx on public.generation_jobs (created_at desc);
create index generation_jobs_topic_idx on public.generation_jobs (topic_id);
create trigger generation_jobs_updated_at before update on public.generation_jobs for each row execute function public.set_updated_at();

-- Generated questions and lessons point back at their job.
alter table public.questions
  add constraint questions_generation_job_fk foreign key (generation_job_id)
  references public.generation_jobs (id) on delete set null;
create index questions_generation_job_idx on public.questions (generation_job_id) where generation_job_id is not null;

alter table public.lessons add column generation_job_id uuid references public.generation_jobs (id) on delete set null;

-- Takes the job for one batch if nobody else holds it. Returns the job, or
-- nothing when it is finished or another tab is working on it.
create function public.claim_generation_job(p_job uuid, p_lease_seconds integer default 360)
returns setof public.generation_jobs
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can run generation jobs' using errcode = '42501';
  end if;
  return query
  update public.generation_jobs
  set status = 'running',
      lease_until = now() + make_interval(secs => least(greatest(p_lease_seconds, 30), 900)),
      started_at = coalesce(started_at, now())
  where id = p_job
    and status in ('queued', 'running')
    and (lease_until is null or lease_until < now())
  returning *;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Usage log (append-only)
-- ---------------------------------------------------------------------
create table public.ai_usage_logs (
  id                 uuid primary key default gen_random_uuid(),
  job_id             uuid references public.generation_jobs (id) on delete set null,
  actor_id           uuid references public.profiles (id) on delete set null,
  purpose            text not null check (purpose in
    ('question_generation', 'question_cross_check', 'question_regeneration', 'lesson_generation')),
  model              text not null,
  input_tokens       integer not null default 0 check (input_tokens >= 0),
  output_tokens      integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens  integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  cost_usd           numeric(10, 6) not null default 0 check (cost_usd >= 0),
  ok                 boolean not null,
  stop_reason        text,
  error              text check (char_length(error) <= 500),
  items_requested    smallint,
  items_returned     smallint,
  duration_ms        integer,
  created_at         timestamptz not null default now()
);
create index ai_usage_logs_created_idx on public.ai_usage_logs (created_at desc);
create index ai_usage_logs_job_idx on public.ai_usage_logs (job_id);

-- Spend in the current calendar month (UTC).
create function public.ai_spend_this_month()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(cost_usd), 0)::numeric
  from public.ai_usage_logs
  where created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

-- ---------------------------------------------------------------------
-- 4. Grants + Row Level Security: admins only
-- ---------------------------------------------------------------------
revoke all on public.ai_settings, public.generation_jobs, public.ai_usage_logs from anon, authenticated;
grant all on public.ai_settings, public.generation_jobs, public.ai_usage_logs to service_role;
grant select, update on public.ai_settings to authenticated;
grant select, insert, update on public.generation_jobs to authenticated;
grant select on public.ai_usage_logs to authenticated;   -- written by the server only

alter table public.ai_settings     enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.ai_usage_logs   enable row level security;

create policy "ai_settings: admin read"   on public.ai_settings for select to authenticated using (public.is_admin());
create policy "ai_settings: admin update" on public.ai_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "generation_jobs: admin read"   on public.generation_jobs for select to authenticated using (public.is_admin());
create policy "generation_jobs: admin insert" on public.generation_jobs for insert to authenticated
  with check (public.is_admin() and requested_by = auth.uid());
create policy "generation_jobs: admin update" on public.generation_jobs for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "ai_usage_logs: admin read" on public.ai_usage_logs for select to authenticated using (public.is_admin());

revoke all on function public.claim_generation_job(uuid, integer) from public, anon;
grant execute on function public.claim_generation_job(uuid, integer) to authenticated;
revoke all on function public.ai_spend_this_month() from public, anon, authenticated;
grant execute on function public.ai_spend_this_month() to service_role;

commit;
