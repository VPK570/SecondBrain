-- =====================================================
-- SecondBrain — Habits + Habit Logs tables
-- Run ONCE in Supabase SQL Editor.
-- =====================================================

-- Habit definitions
create table habits (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  icon text default '✓',
  frequency text default 'daily' check (frequency in ('daily', 'weekly', 'monthly')),
  target_count integer default 1,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Daily habit check-ins
create table habit_logs (
  id uuid default gen_random_uuid() primary key,
  habit_id uuid references habits(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  logged_date date not null,
  count integer default 1,
  notes text,
  unique(habit_id, logged_date)
);

-- Enable RLS
alter table habits enable row level security;
alter table habit_logs enable row level security;

-- RLS policies
create policy "Users can CRUD their own habits"
  on habits for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own habit logs"
  on habit_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
