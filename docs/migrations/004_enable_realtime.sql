-- =====================================================
-- SecondBrain — Enable Supabase Realtime for app tables
-- Run ONCE in Supabase SQL Editor.
-- Idempotent: only adds tables not already in the publication.
-- =====================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table tasks, projects, inbox_dumps;
  end if;
end $$;
