-- =====================================================
-- SecondBrain — website notifications for calendar events
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
--
-- The website already notifies about tasks, the morning brief and habits. With
-- this it also does for Google Calendar events, in the same 5-minute job.
-- =====================================================

-- Minutes before an event starts. Null means no notifications about events.
alter table user_settings add column if not exists event_lead_minutes integer default 10;

alter table user_settings drop constraint if exists user_settings_event_lead_check;
alter table user_settings add constraint user_settings_event_lead_check
  check (event_lead_minutes between 0 and 1440);

-- What was already sent, so nobody is told twice. The key holds the start, so
-- an event that is moved rings again. Rows are deleted after two days.
create table if not exists event_reminders (
  user_id uuid references auth.users(id) on delete cascade not null,
  event_key text not null,
  sent_at timestamp with time zone default now() not null,
  primary key (user_id, event_key)
);

alter table event_reminders enable row level security;

drop policy if exists "Users can CRUD their own event reminders" on event_reminders;
create policy "Users can CRUD their own event reminders"
  on event_reminders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on table event_reminders to authenticated, service_role;
