-- =====================================================================
-- Elevate · Migration 0002 · Assign roles when app_metadata is set
-- =====================================================================
-- Why: Supabase's admin createUser() inserts the auth user FIRST and writes
-- app_metadata in a follow-up UPDATE. The 0001 insert trigger therefore never
-- saw role = 'student', and server-created children became parents.
--
-- This adds an AFTER UPDATE trigger on auth.users.raw_app_meta_data:
--   role -> 'student' : converts the just-created profile into a student
--                       (profile role, student_profiles row, parent link),
--                       in the same transaction as Supabase's update.
--   role -> 'admin'   : syncs profiles.role, so promoting an admin is one step.
-- Only the server (secret key) can change raw_app_meta_data.
-- =====================================================================

begin;

create function public.handle_user_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta     jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  new_role text  := meta ->> 'role';
  old_role text  := coalesce(old.raw_app_meta_data, '{}'::jsonb) ->> 'role';
  v_name   text;
begin
  if new_role is not distinct from old_role then
    return new;
  end if;

  if new_role = 'student' then
    if exists (select 1 from public.student_profiles where id = new.id) then
      return new;
    end if;
    -- Never turn a real parent (one with children) into a student.
    if exists (select 1 from public.parent_students where parent_id = new.id) then
      raise exception 'An account that has children cannot become a student';
    end if;
    if meta ->> 'parent_id' is null or meta ->> 'username' is null or meta ->> 'year_group' is null then
      raise exception 'Student accounts need parent_id, username and year_group';
    end if;

    v_name := left(btrim(coalesce(meta ->> 'display_name', '')), 50);
    if v_name = '' then
      v_name := 'Student';
    end if;

    delete from public.parent_profiles where id = new.id;

    insert into public.profiles (id, role, display_name)
    values (new.id, 'student', v_name)
    on conflict (id) do update set role = 'student', display_name = excluded.display_name;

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

  elsif new_role = 'admin' then
    update public.profiles set role = 'admin' where id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function public.handle_user_role_change() from public, anon, authenticated;

create trigger on_auth_user_role_changed
  after update of raw_app_meta_data on auth.users
  for each row execute function public.handle_user_role_change();

commit;
