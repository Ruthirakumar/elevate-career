-- Elevate · 0009 · Rate limits for sign-in, sign-up and account creation (spec §14)
--
-- Log-ins run on the server, so Supabase's own per-IP limits see the server's
-- address for everyone. This table lets the app limit attempts per account and
-- per visitor instead. Keys are SHA-256 hashes made by the app (no emails,
-- usernames or IP addresses are stored), and rows expire with their window.
--
-- Only the server (service role) can use it. Browsers have no access at all.
--
-- Run after 0001. Independent of 0005–0008. Safe to run once.

create table public.rate_limits (
  key          text primary key check (char_length(key) between 8 and 120),
  window_start timestamptz not null default now(),
  hits         integer not null default 0
);
comment on table public.rate_limits is 'Hashed rate-limit counters. Server-only; rows expire with their window.';

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;
grant all on public.rate_limits to service_role;

-- Returns true if another attempt is allowed under `p_max` per `p_window_seconds`.
-- With p_consume, also records an attempt (call it after a failure, or before
-- an action that always counts).
create function public.rate_limit(p_key text, p_max integer, p_window_seconds integer, p_consume boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.rate_limits;
begin
  if p_key is null or p_max < 1 or p_window_seconds < 1 then
    raise exception 'Bad rate limit arguments' using errcode = '22023';
  end if;

  select * into v from public.rate_limits where key = p_key for update;
  if v.key is not null and v.window_start < now() - make_interval(secs => p_window_seconds) then
    -- Window over: start again.
    update public.rate_limits set window_start = now(), hits = 0 where key = p_key returning * into v;
  end if;

  if coalesce(v.hits, 0) >= p_max then
    return false;
  end if;

  if p_consume then
    insert into public.rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
    on conflict (key) do update set hits = r.hits + 1;
  end if;

  -- Light housekeeping: drop rows idle for over a day.
  if random() < 0.02 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return true;
end;
$$;

-- Clears an account's counter after a successful log-in.
create function public.rate_limit_reset(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.rate_limits where key = p_key;
$$;

revoke all on function public.rate_limit(text, integer, integer, boolean) from public, anon, authenticated;
revoke all on function public.rate_limit_reset(text) from public, anon, authenticated;
grant execute on function public.rate_limit(text, integer, integer, boolean) to service_role;
grant execute on function public.rate_limit_reset(text) to service_role;
