-- =====================================================
-- SecondBrain — user_settings (Google Calendar integration)
-- Run ONCE in Supabase SQL Editor.
-- Idempotent: safe to re-run.
-- =====================================================

create table if not exists user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_calendar_refresh_token text,
  google_calendar_connected boolean default false,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

-- Enable RLS
alter table user_settings enable row level security;

-- RLS policies
drop policy if exists "Users can CRUD their own settings" on user_settings;
create policy "Users can CRUD their own settings"
  on user_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Auto-update updated_at on changes
create or replace function update_user_settings_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists user_settings_updated_at on user_settings;
create trigger user_settings_updated_at
  before update on user_settings
  for each row
  execute function update_user_settings_updated_at();
