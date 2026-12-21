-- =====================================================
-- SecondBrain — move OAuth secrets out of client-readable tables
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
--
-- Deploy together with the app version that reads user_secrets via
-- SUPABASE_SERVICE_ROLE_KEY (set that env var in Vercel first).
-- =====================================================

create table if not exists user_secrets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_calendar_refresh_token text,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

-- RLS on with NO policies: anon/authenticated roles can't read or write.
-- Only the service role (server-side API routes) can access this table.
alter table user_secrets enable row level security;
revoke all on user_secrets from anon, authenticated;

-- Copy existing tokens across, then remove them from user_settings.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_settings'
      and column_name = 'google_calendar_refresh_token'
  ) then
    insert into user_secrets (user_id, google_calendar_refresh_token)
    select user_id, google_calendar_refresh_token
    from user_settings
    where google_calendar_refresh_token is not null
    on conflict (user_id) do update
      set google_calendar_refresh_token = excluded.google_calendar_refresh_token;

    alter table user_settings drop column google_calendar_refresh_token;
  end if;
end $$;
