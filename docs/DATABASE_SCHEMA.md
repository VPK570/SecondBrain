# Supabase Database Schema

> **Don't build from this file.** The numbered files in [`docs/migrations`](migrations) are the source of truth for the database. This page is older than most of them and is kept only for its history. It misses tables that the app uses today, such as `inbox_items`, `user_settings`, `user_secrets`, `ai_usage`, `daily_briefs` and `push_subscriptions`. It also lists "future" tables that were built differently or never built.

## Current Tables (Phase 1-5)

The SQL below is retained for historical context. Do not run it on an existing database.

```sql
-- 1. Projects Table
create table projects (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  status text default 'active' check (status in ('active', 'completed', 'archived')),
  notes jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Tasks Table (with JSONB content for Notion-style notes)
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

-- 3. Inbox Dumps Table (raw brain dumps before AI processing)
create table inbox_dumps (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  raw_text text not null,
  processed boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Enable Row Level Security (RLS)
alter table projects enable row level security;
alter table tasks enable row level security;
alter table inbox_dumps enable row level security;

-- 5. RLS Policies (Strict User Isolation)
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
```

---

## Future Tables (Phase 6-11)

Run these when building the respective phases. Each section is independent.

### Phase 6: Todos

```sql
-- Standalone todos (independent of projects)
create table todos (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  completed boolean default false,
  due_date timestamp with time zone,
  recurrence text check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  tags text[] default '{}',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table todos enable row level security;

create policy "Users can CRUD their own todos"
  on todos for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Phase 7: Notes

```sql
-- Folders for note organization
create table folders (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  parent_id uuid references folders(id) on delete cascade,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Free-form Notion-style notes
create table notes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null default 'Untitled',
  content jsonb default '{}'::jsonb,
  folder_id uuid references folders(id) on delete set null,
  tags text[] default '{}',
  pinned boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table folders enable row level security;
alter table notes enable row level security;

create policy "Users can CRUD their own folders"
  on folders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own notes"
  on notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Phase 8: Ideation

```sql
-- Brain dump captures before AI processing
create table ideas (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  raw_text text not null,
  parsed_type text check (parsed_type in ('task', 'note', 'idea', 'todo', 'unknown')),
  parsed_data jsonb default '{}'::jsonb,
  confidence numeric(3,2),
  status text default 'captured' check (status in ('captured', 'processed', 'dismissed')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table ideas enable row level security;

create policy "Users can CRUD their own ideas"
  on ideas for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Phase 9: Life & Learning

```sql
-- Habit definitions
create table habits (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  icon text,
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

-- Learning goals with progress
create table learning_goals (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  description text,
  status text default 'active' check (status in ('active', 'completed', 'paused')),
  progress integer default 0 check (progress >= 0 and progress <= 100),
  deadline timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Reading list (books, articles, videos, podcasts)
create table reading_list (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  author text,
  type text default 'book' check (type in ('book', 'article', 'paper', 'video', 'podcast')),
  status text default 'to_read' check (status in ('to_read', 'in_progress', 'completed')),
  notes jsonb default '{}'::jsonb,
  rating integer check (rating >= 1 and rating <= 5),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table habits enable row level security;
alter table habit_logs enable row level security;
alter table learning_goals enable row level security;
alter table reading_list enable row level security;

create policy "Users can CRUD their own habits"
  on habits for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own habit logs"
  on habit_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own learning goals"
  on learning_goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own reading list"
  on reading_list for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Phase 10: Money Tracking

```sql
-- Income and expense transactions
create table transactions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  type text not null check (type in ('income', 'expense')),
  amount numeric(12,2) not null,
  category text not null,
  description text,
  date date not null default current_date,
  recurring boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Category budgets
create table budgets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  category text not null,
  amount numeric(12,2) not null,
  period text default 'monthly' check (period in ('weekly', 'monthly', 'yearly')),
  unique(user_id, category, period)
);

alter table transactions enable row level security;
alter table budgets enable row level security;

create policy "Users can CRUD their own transactions"
  on transactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can CRUD their own budgets"
  on budgets for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Phase 11: AI Assistant

```sql
-- Assistant chat history
create table assistant_conversations (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  messages jsonb default '[]'::jsonb,
  context text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table assistant_conversations enable row level security;

create policy "Users can CRUD their own assistant conversations"
  on assistant_conversations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

---

### Phase 12: Study Tracker

```sql
-- 1. Subjects (with exam date)
create table subjects (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  exam_date date,
  color text default '#6750A4',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Topics (hierarchical, with confidence tracking)
create table topics (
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
create table study_sessions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  subject_id uuid references subjects(id) on delete cascade not null,
  duration_minutes integer not null,
  notes text,
  date date not null default current_date,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Session-Topic junction
create table session_topics (
  session_id uuid references study_sessions(id) on delete cascade not null,
  topic_id uuid references topics(id) on delete cascade not null,
  primary key (session_id, topic_id)
);

-- 5. Assessments (quizzes, tests, midterms, finals)
create table assessments (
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
create table assignments (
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
create policy "Users can CRUD their own subjects" on subjects for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can CRUD their own topics" on topics for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can CRUD their own study_sessions" on study_sessions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can CRUD their own session_topics" on session_topics for all
  using (exists (
    select 1 from study_sessions where id = session_id and user_id = auth.uid()
  )) with check (exists (
    select 1 from study_sessions where id = session_id and user_id = auth.uid()
  ));
create policy "Users can CRUD their own assessments" on assessments for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can CRUD their own assignments" on assignments for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```
