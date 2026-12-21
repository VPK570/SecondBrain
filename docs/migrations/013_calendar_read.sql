-- =====================================================
-- SecondBrain — read events from chosen Google calendars
-- Run in Supabase SQL Editor BEFORE deploying the app version that uses it.
-- Idempotent: safe to re-run.
-- =====================================================

-- Calendars whose events appear in the Today "Schedule" and the daily brief.
-- 'primary' is Google's alias for the user's main calendar.
alter table user_settings
  add column if not exists calendar_ids text[] not null default array['primary']::text[];

-- Keep the list small: each id costs one Google API call per refresh.
alter table user_settings drop constraint if exists user_settings_calendar_ids_check;
alter table user_settings add constraint user_settings_calendar_ids_check
  check (cardinality(calendar_ids) between 0 and 10);
