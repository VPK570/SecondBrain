-- =====================================================
-- SecondBrain — focus timer
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
--
-- One row per time you pressed Start on a task. A row without an ended_at is
-- the timer that is running now, and there can be only one of those per person,
-- however many devices they use.
-- =====================================================

create table if not exists focus_sessions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  task_id uuid references tasks(id) on delete set null,
  title text not null,                    -- a copy, so the history survives a deleted task
  started_at timestamp with time zone not null default now(),
  ended_at timestamp with time zone,      -- null while it is running
  created_at timestamp with time zone not null default now()
);

alter table focus_sessions drop constraint if exists focus_sessions_ends_after_start;
alter table focus_sessions add constraint focus_sessions_ends_after_start
  check (ended_at is null or ended_at >= started_at);

create unique index if not exists focus_sessions_one_running_key
  on focus_sessions (user_id) where ended_at is null;
create index if not exists focus_sessions_user_started_idx
  on focus_sessions (user_id, started_at desc);

alter table focus_sessions enable row level security;

drop policy if exists "Users can CRUD their own focus sessions" on focus_sessions;
create policy "Users can CRUD their own focus sessions"
  on focus_sessions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on table focus_sessions to authenticated;
grant all on table focus_sessions to service_role;

-- Live updates, so a timer started on the phone shows on the laptop.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'focus_sessions'
  ) then
    alter publication supabase_realtime add table focus_sessions;
  end if;
end $$;
