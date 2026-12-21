-- =====================================================
-- SecondBrain — Web Push notifications
-- Part 1: run in Supabase SQL Editor. Idempotent: safe to re-run.
-- Part 2 (the 5-minute scheduler) is at the bottom: fill in your URL and
-- CRON_SECRET and run it once, separately.
-- =====================================================

-- One row per browser/device that allowed notifications.
create table if not exists push_subscriptions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  last_success_at timestamp with time zone
);

create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;

drop policy if exists "Users can CRUD their own push subscriptions" on push_subscriptions;
create policy "Users can CRUD their own push subscriptions"
  on push_subscriptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Notification preferences. Times are the user's local wall-clock times.
alter table user_settings add column if not exists timezone text not null default 'UTC';
alter table user_settings add column if not exists brief_push boolean not null default true;
alter table user_settings add column if not exists brief_time time not null default '08:00';
alter table user_settings add column if not exists habit_nudge_time time default '20:00';  -- null = off
alter table user_settings add column if not exists reminder_lead_minutes integer not null default 10;
alter table user_settings add column if not exists quiet_start time;                       -- null = no quiet hours
alter table user_settings add column if not exists quiet_end time;
alter table user_settings add column if not exists last_brief_push_on date;
alter table user_settings add column if not exists last_habit_push_on date;

alter table user_settings drop constraint if exists user_settings_reminder_lead_check;
alter table user_settings add constraint user_settings_reminder_lead_check
  check (reminder_lead_minutes between 0 and 1440);

-- Each timed task is reminded once. Moving its due date re-arms the reminder.
alter table tasks add column if not exists notified_at timestamp with time zone;

create or replace function reset_task_notified_at()
returns trigger as $$
begin
  if new.due_date is distinct from old.due_date then
    new.notified_at = null;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists tasks_reset_notified_at on tasks;
create trigger tasks_reset_notified_at
  before update of due_date on tasks
  for each row
  execute function reset_task_notified_at();

create index if not exists tasks_pending_reminder_idx
  on tasks (due_date)
  where notified_at is null and status <> 'done';

-- =====================================================
-- Part 2 — scheduler (run once, after Part 1 and after deploying).
-- 1. Database → Extensions: enable "pg_cron" and "pg_net".
-- 2. Replace YOUR-APP and YOUR_CRON_SECRET below (same value as the
--    CRON_SECRET env var in Vercel), then run:
--
-- select cron.schedule(
--   'secondbrain-push-tick',
--   '*/5 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://YOUR-APP.vercel.app/api/push/tick',
--     headers := jsonb_build_object(
--       'Authorization', 'Bearer YOUR_CRON_SECRET',
--       'Content-Type', 'application/json'
--     ),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 55000
--   );
--   $$
-- );
--
-- To change it later: select cron.unschedule('secondbrain-push-tick');
-- To see recent runs:  select * from net._http_response order by created desc limit 10;
-- =====================================================
