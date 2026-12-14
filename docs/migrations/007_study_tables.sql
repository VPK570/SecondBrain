-- =====================================================
-- SecondBrain — Study Tracker tables (Phase 12)
-- Run ONCE in Supabase SQL Editor.
-- Idempotent: safe to re-run.
-- =====================================================

-- 1. Subjects (with exam date)
create table if not exists subjects (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  exam_date date,
  color text default '#6750A4',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Topics (hierarchical, with confidence tracking)
create table if not exists topics (
  id uuid default gen_random_uuid() primary key,
  subject_id uuid references subjects(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  parent_id uuid references topics(id) on delete cascade,
  name text not null,
  confidence text default 'not_started' check (confidence in ('not_started', 'weak', 'medium', 'strong')),
  last_studied_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Study Sessions
create table if not exists study_sessions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  subject_id uuid references subjects(id) on delete cascade not null,
  duration_minutes integer not null,
  notes text,
  date date not null default current_date,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Session-Topic junction (no user_id — scoped via study_sessions)
create table if not exists session_topics (
  session_id uuid references study_sessions(id) on delete cascade not null,
  topic_id uuid references topics(id) on delete cascade not null,
  primary key (session_id, topic_id)
);

-- 5. Assessments (quizzes, tests, midterms, finals)
create table if not exists assessments (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  subject_id uuid references subjects(id) on delete cascade not null,
  title text not null,
  type text default 'quiz' check (type in ('quiz', 'test', 'midterm', 'final', 'other')),
  date date not null,
  max_marks integer,
  obtained_marks integer,
  notes text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 6. Assignments (homework, submissions)
create table if not exists assignments (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  subject_id uuid references subjects(id) on delete cascade not null,
  title text not null,
  due_date date not null,
  status text default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text default 'medium' check (priority in ('low', 'medium', 'high')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable RLS
alter table subjects enable row level security;
alter table topics enable row level security;
alter table study_sessions enable row level security;
alter table session_topics enable row level security;
alter table assessments enable row level security;
alter table assignments enable row level security;

-- RLS Policies
drop policy if exists "Users can CRUD their own subjects" on subjects;
create policy "Users can CRUD their own subjects" on subjects for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can CRUD their own topics" on topics;
create policy "Users can CRUD their own topics" on topics for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can CRUD their own study_sessions" on study_sessions;
create policy "Users can CRUD their own study_sessions" on study_sessions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can CRUD their own session_topics" on session_topics;
create policy "Users can CRUD their own session_topics" on session_topics for all
  using (exists (
    select 1 from study_sessions where id = session_id and user_id = auth.uid()
  )) with check (exists (
    select 1 from study_sessions where id = session_id and user_id = auth.uid()
  ));

drop policy if exists "Users can CRUD their own assessments" on assessments;
create policy "Users can CRUD their own assessments" on assessments for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can CRUD their own assignments" on assignments;
create policy "Users can CRUD their own assignments" on assignments for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
