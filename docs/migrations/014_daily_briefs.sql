-- =====================================================
-- SecondBrain — one AI daily brief per user per day
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
-- =====================================================

create table if not exists daily_briefs (
  user_id uuid references auth.users(id) on delete cascade not null,
  day date not null,                      -- the user's local date
  content jsonb not null,                 -- { "lines": string[], "top3": string[] }
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (user_id, day)
);

alter table daily_briefs enable row level security;

drop policy if exists "Users can CRUD their own briefs" on daily_briefs;
create policy "Users can CRUD their own briefs"
  on daily_briefs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
