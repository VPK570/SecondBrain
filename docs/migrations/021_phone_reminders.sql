-- =====================================================
-- SecondBrain — one reminder per task, not two
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
--
-- Tasks with a deadline are also put in Google Calendar, which reminds you of
-- them. The Android app does that itself, so once it is allowed to ring it says
-- so here, and new task events in Google stay silent. Without the app nothing
-- changes.
-- =====================================================

-- The last day the Android app was there and allowed to show notifications.
alter table user_settings add column if not exists phone_seen_at timestamp with time zone;
