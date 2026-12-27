-- =====================================================================
-- Elevate · Migration 0001 · Identity, roles and parent–child links
-- =====================================================================
-- Run once in Supabase → SQL Editor. Safe to read top to bottom:
--   1. Types           app_role enum
--   2. Tables          profiles, parent_profiles, student_profiles,
--                      parent_students, audit_logs
--   3. Triggers        updated_at; create profile rows on sign-up
--   4. Helpers         my_role(), is_admin(), is_parent_of()
--   5. Security        RLS policies + least-privilege grants
--
-- Security model
--   * A user's role comes ONLY from auth.users.raw_app_meta_data, which
--     only the server (secret key) can set. Sign-up data supplied by the
--     browser (raw_user_meta_data) can never grant a role.
--   * New sign-ups are parents. Students are created by the server on a
--     parent's behalf. Admins are promoted manually (see docs/DATABASE.md).
--   * Children's data is minimal: display name, username, year group,
--     target region, avatar choice. No email, surname, DOB or school.
--   * Browsers can read only their own rows (or their children's).
--     Writes that matter go through server code using the secret key.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Types
-- ---------------------------------------------------------------------
create type public.app_role as enum ('student', 'parent', 'admin');

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- One row per auth user. Replaces a separate "users" table.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         public.app_role not null default 'parent',
  display_name text not null check (char_length(display_name) between 1 and 50),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.profiles is 'One row per signed-up user; role is set server-side only.';

create table public.parent_profiles (
  id         uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.student_profiles (
  id            uuid primary key references public.profiles (id) on delete cascade,
  -- Login name chosen by the parent. Lower-case letters, digits, underscore.
  username      text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  -- UK school year. The 11+ is usually sat at the start of Year 6.
  year_group    smallint not null check (year_group between 3 and 6),
  target_region text check (char_length(target_region) <= 60),
  avatar_key    text check (char_length(avatar_key) <= 30),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.student_profiles is 'Children. Deliberately minimal personal data (UK Children''s Code).';

create table public.parent_students (
  parent_id  uuid not null references public.parent_profiles (id) on delete cascade,
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (parent_id, student_id)
);
create index parent_students_student_idx on public.parent_students (student_id);

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,            -- e.g. 'student.create', 'question.publish'
  entity_type text not null,            -- e.g. 'student_profile', 'question'
  entity_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx  on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------
-- 3. Triggers
-- ---------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at         before update on public.profiles         for each row execute function public.set_updated_at();
create trigger parent_profiles_updated_at  before update on public.parent_profiles  for each row execute function public.set_updated_at();
create trigger student_profiles_updated_at before update on public.student_profiles for each row execute function public.set_updated_at();

-- Creates the profile rows for every new auth user, in the same transaction.
--   parent  (default): profiles + parent_profiles
--   student (server-created, app_metadata carries username, year_group,
--            parent_id): profiles + student_profiles + parent_students
--   admin   : never via sign-up; promote manually.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta     jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  v_role   public.app_role := coalesce(nullif(meta ->> 'role', ''), 'parent')::public.app_role;
  v_name   text;
begin
  if v_role = 'admin' then
    raise exception 'Admin accounts cannot be created at sign-up';
  end if;

  if v_role = 'student' then
    v_name := left(btrim(coalesce(meta ->> 'display_name', '')), 50);
  else
    -- Parent name comes from the sign-up form (user-supplied, display only).
    v_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 50);
  end if;
  if v_name = '' then
    v_name := case v_role when 'student' then 'Student' else 'Parent' end;
  end if;

  insert into public.profiles (id, role, display_name) values (new.id, v_role, v_name);

  if v_role = 'parent' then
    insert into public.parent_profiles (id) values (new.id);
  else
    if meta ->> 'parent_id' is null or meta ->> 'username' is null or meta ->> 'year_group' is null then
      raise exception 'Student accounts need parent_id, username and year_group';
    end if;

    insert into public.student_profiles (id, username, year_group, target_region, avatar_key)
    values (
      new.id,
      lower(meta ->> 'username'),
      (meta ->> 'year_group')::smallint,
      nullif(left(btrim(coalesce(meta ->> 'target_region', '')), 60), ''),
      nullif(meta ->> 'avatar_key', '')
    );

    insert into public.parent_students (parent_id, student_id)
    values ((meta ->> 'parent_id')::uuid, new.id);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. Helper functions (used by RLS policies)
-- ---------------------------------------------------------------------
-- SECURITY DEFINER so policies can look up roles without recursive RLS.

create function public.my_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid();
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create function public.is_parent_of(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.parent_students
    where parent_id = auth.uid() and student_id = p_student_id
  );
$$;

-- ---------------------------------------------------------------------
-- 5. Security: least-privilege grants + Row Level Security
-- ---------------------------------------------------------------------

-- Start from nothing for browser roles, then grant only what is needed.
revoke all on public.profiles, public.parent_profiles, public.student_profiles,
              public.parent_students, public.audit_logs
  from anon, authenticated;

grant all on public.profiles, public.parent_profiles, public.student_profiles,
             public.parent_students, public.audit_logs
  to service_role;

grant select on public.profiles, public.parent_profiles, public.student_profiles,
                public.parent_students, public.audit_logs
  to authenticated;

-- Column-level update rights: nobody can change a role, id or username
-- from the browser.
grant update (display_name)                         on public.profiles         to authenticated;
grant update (year_group, target_region, avatar_key) on public.student_profiles to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.my_role(), public.is_admin(), public.is_parent_of(uuid) from public, anon;
grant execute on function public.my_role(), public.is_admin(), public.is_parent_of(uuid) to authenticated;

alter table public.profiles         enable row level security;
alter table public.parent_profiles  enable row level security;
alter table public.student_profiles enable row level security;
alter table public.parent_students  enable row level security;
alter table public.audit_logs       enable row level security;

-- profiles: yourself, your children, or admin.
create policy "profiles: read own, children's, or admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_parent_of(id) or public.is_admin());

create policy "profiles: update own name"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- parent_profiles: yourself or admin.
create policy "parent_profiles: read own or admin"
  on public.parent_profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

-- student_profiles: the child, their parents, or admin.
create policy "student_profiles: read self, parent, or admin"
  on public.student_profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_parent_of(id) or public.is_admin());

create policy "student_profiles: parent updates child settings"
  on public.student_profiles for update to authenticated
  using (public.is_parent_of(id))
  with check (public.is_parent_of(id));

-- parent_students: either side of the link, or admin. Writes are server-only.
create policy "parent_students: read own links or admin"
  on public.parent_students for select to authenticated
  using (parent_id = (select auth.uid()) or student_id = (select auth.uid()) or public.is_admin());

-- audit_logs: admins read; only the server writes.
create policy "audit_logs: admin read"
  on public.audit_logs for select to authenticated
  using (public.is_admin());

commit;
