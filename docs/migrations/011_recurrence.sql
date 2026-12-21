-- =====================================================
-- SecondBrain — recurring tasks
-- Run in Supabase SQL Editor BEFORE deploying the app version that uses it
-- (the app selects these columns). Idempotent: safe to re-run.
-- =====================================================

alter table tasks add column if not exists recurrence_rule text;
alter table tasks add column if not exists recurrence_parent_id uuid
  references tasks(id) on delete set null;

-- Rules: 'daily' | 'weekdays' | 'weekly:0,1,...' (0=Sun) | 'monthly:1..31'
alter table tasks drop constraint if exists tasks_recurrence_rule_check;
alter table tasks add constraint tasks_recurrence_rule_check check (
  recurrence_rule is null
  or recurrence_rule in ('daily', 'weekdays')
  or recurrence_rule ~ '^weekly:[0-6](,[0-6])*$'
  or recurrence_rule ~ '^monthly:([1-9]|[12][0-9]|3[01])$'
);

create index if not exists tasks_recurrence_parent_idx
  on tasks (recurrence_parent_id) where recurrence_parent_id is not null;
