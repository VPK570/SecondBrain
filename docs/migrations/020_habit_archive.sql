-- =====================================================
-- SecondBrain — put habits away without losing their history
-- Run in Supabase SQL Editor. Idempotent: safe to re-run.
--
-- A habit with archived_at set is hidden from Today and from the habit garden,
-- and can be brought back with every check-in it had. Until this file has been
-- run, everything else about habits keeps working.
-- =====================================================

alter table habits add column if not exists archived_at timestamp with time zone;

-- Both tables have had Row Level Security and their policies since 005_habits.sql.
grant select, insert, update, delete on table habits, habit_logs to authenticated;
grant all on table habits, habit_logs to service_role;

-- Live updates, so a habit ticked on the phone shows on the laptop.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['habits', 'habit_logs']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table %I', tbl);
    end if;
  end loop;
end $$;
