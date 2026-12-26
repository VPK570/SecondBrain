-- =====================================================
-- SecondBrain — let the app reach its own tables
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
--
-- New Supabase projects don't give the app access to tables on their own, so
-- a fresh install answers "permission denied for table tasks". Older projects
-- already have these grants, and running this changes nothing there.
--
-- Row Level Security still decides which rows a person can see or change.
-- Nothing is granted to anon: signed-out visitors have no data to load.
--
-- Tables that don't exist yet are skipped. If you create one later
-- (017_notes.sql, 018_focus_sessions.sql), run this file again.
-- =====================================================

grant usage on schema public to authenticated, service_role;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'projects',
    'tasks',
    'inbox_dumps',
    'inbox_items',
    'habits',
    'habit_logs',
    'user_settings',
    'subjects',
    'topics',
    'study_sessions',
    'session_topics',
    'assessments',
    'assignments',
    'daily_briefs',
    'push_subscriptions',
    'notes',
    'focus_sessions'
  ]
  loop
    if to_regclass(format('public.%I', tbl)) is not null then
      execute format(
        'grant select, insert, update, delete on table public.%I to authenticated, service_role',
        tbl
      );
    end if;
  end loop;

  -- People may read their own AI usage. Only consume_ai_quota() may change it,
  -- or the daily limit would mean nothing.
  if to_regclass('public.ai_usage') is not null then
    grant select on table public.ai_usage to authenticated;
    grant select, insert, update, delete on table public.ai_usage to service_role;
  end if;

  -- Google sign-in tokens: only our server, with the service role.
  if to_regclass('public.user_secrets') is not null then
    revoke all on table public.user_secrets from anon, authenticated;
    grant select, insert, update, delete on table public.user_secrets to service_role;
  end if;
end $$;
