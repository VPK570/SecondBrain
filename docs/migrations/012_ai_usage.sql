-- =====================================================
-- SecondBrain — per-user daily AI usage counter (rate limiting)
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
-- =====================================================

create table if not exists ai_usage (
  user_id uuid references auth.users(id) on delete cascade not null,
  day date not null default (timezone('utc'::text, now()))::date,
  count integer not null default 0,
  primary key (user_id, day)
);

alter table ai_usage enable row level security;

-- Users may read their own usage; writes only happen via the function below.
drop policy if exists "Users can read their own AI usage" on ai_usage;
create policy "Users can read their own AI usage"
  on ai_usage for select
  using (auth.uid() = user_id);

-- Atomically count one AI call for the caller. Returns the new count, or -1
-- (without counting) when the daily limit is already reached.
create or replace function consume_ai_quota(p_limit integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (timezone('utc'::text, now()))::date;
  new_count integer;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  insert into ai_usage (user_id, day, count)
  values (uid, today, 1)
  on conflict (user_id, day) do update
    set count = ai_usage.count + 1
    where ai_usage.count < p_limit
  returning count into new_count;

  return coalesce(new_count, -1);
end;
$$;

revoke all on function consume_ai_quota(integer) from public, anon;
grant execute on function consume_ai_quota(integer) to authenticated;
