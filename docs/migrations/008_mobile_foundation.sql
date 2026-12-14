-- =====================================================
-- SecondBrain — mobile-first task and inbox foundation
-- Run after migrations 001–007.
-- Idempotent where PostgreSQL permits it.
-- =====================================================

begin;

-- A due date is a deadline; scheduled_for is the day a task should appear
-- in the user's plan. Keeping them separate makes the Today view reliable.
alter table tasks add column if not exists scheduled_for date;
alter table tasks add column if not exists completed_at timestamp with time zone;
alter table tasks add column if not exists snoozed_until timestamp with time zone;
alter table tasks add column if not exists google_calendar_event_id text;
alter table tasks add column if not exists updated_at timestamp with time zone
  default timezone('utc'::text, now()) not null;

-- Keep completion metadata correct regardless of which client updates a task.
create or replace function public.maintain_task_lifecycle()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc'::text, now());

  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at = coalesce(new.completed_at, timezone('utc'::text, now()));
  elsif new.status is distinct from 'done' then
    new.completed_at = null;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_updated_at on tasks;
drop trigger if exists tasks_lifecycle on tasks;
create trigger tasks_lifecycle
  before insert or update on tasks
  for each row execute function public.maintain_task_lifecycle();

-- Do not permit a task to reference another user's project.
create or replace function public.assert_task_project_owner()
returns trigger
language plpgsql
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from projects p where p.id = new.project_id and p.user_id = new.user_id
  ) then
    raise exception 'A task can only belong to a project owned by the same user';
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_project_owner on tasks;
create trigger tasks_project_owner
  before insert or update of user_id, project_id on tasks
  for each row execute function public.assert_task_project_owner();

-- The fast, unstructured capture queue. A capture can later create a task,
-- note, or project without losing the original text.
create table if not exists inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) > 0),
  source text not null default 'typed' check (source in ('typed', 'voice', 'share', 'import', 'ai')),
  state text not null default 'inbox' check (state in ('inbox', 'processing', 'converted', 'dismissed')),
  suggested_type text check (suggested_type in ('task', 'note', 'idea', 'reminder')),
  extracted_data jsonb not null default '{}'::jsonb,
  converted_task_id uuid references tasks(id) on delete set null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  processed_at timestamp with time zone
);

alter table inbox_items enable row level security;
drop policy if exists "Users can CRUD their own inbox items" on inbox_items;
create policy "Users can CRUD their own inbox items"
  on inbox_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- The stored timezone lets server queries calculate a person's local Today.
alter table user_settings add column if not exists timezone text not null default 'UTC';

-- Match the UI's actual project lifecycle vocabulary.
update projects set status = 'completed' where status = 'done';
alter table projects drop constraint if exists projects_status_check;
alter table projects add constraint projects_status_check
  check (status in ('active', 'paused', 'completed', 'archived'));

-- Query paths used by Today, Inbox, and Calendar sync.
create index if not exists tasks_user_status_scheduled_idx
  on tasks (user_id, status, scheduled_for);
create index if not exists tasks_user_status_due_idx
  on tasks (user_id, status, due_date);
create index if not exists inbox_items_user_state_created_idx
  on inbox_items (user_id, state, created_at desc);
create index if not exists projects_user_status_idx
  on projects (user_id, status);

-- Server/client callers supply the user's local date. This is deliberately a
-- security-invoker function, so existing RLS remains the access boundary.
create or replace function public.get_today_tasks(local_day date)
returns setof tasks
language sql
stable
security invoker
set search_path = public
as $$
  select t.*
  from tasks t
  where t.user_id = auth.uid()
    and t.status <> 'done'
    and (t.snoozed_until is null or t.snoozed_until <= local_day::timestamp)
    and (
      t.scheduled_for = local_day
      or t.due_date::date = local_day
      or t.due_date::date < local_day
    )
  order by
    case when t.due_date::date < local_day then 0 else 1 end,
    t.scheduled_for nulls last,
    t.due_date nulls last,
    t.created_at;
$$;

-- Realtime listeners can subscribe to the new Inbox table.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'inbox_items'
  ) then
    alter publication supabase_realtime add table inbox_items;
  end if;
end $$;

commit;
