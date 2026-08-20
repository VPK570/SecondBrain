-- =====================================================
-- SecondBrain — Full Database Setup
-- Run this ONCE in Supabase SQL Editor
-- =====================================================

-- 1. Projects Table (with notes column)
create table projects (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  status text default 'active' check (status in ('active', 'completed', 'archived')),
  notes jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Tasks Table
create table tasks (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  project_id uuid references projects(id) on delete set null,
  title text not null,
  content jsonb default '{}'::jsonb,
  status text default 'todo' check (status in ('todo', 'in_progress', 'done')),
  due_date timestamp with time zone,
  is_unsure boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Inbox Dumps Table
create table inbox_dumps (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  raw_text text not null,
  processed boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Enable Row Level Security
alter table projects enable row level security;
alter table tasks enable row level security;
alter table inbox_dumps enable row level security;

-- 5. RLS Policies
create policy "Users can CRUD their own projects"
  on projects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own tasks"
  on tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own inbox dumps"
  on inbox_dumps for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
