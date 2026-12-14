-- =====================================================
-- SecondBrain — Task detail fields for the mobile UI
-- Run after 008_mobile_foundation.sql.
-- Idempotent: safe to re-run.
-- =====================================================

begin;

-- A lightweight checklist keeps subtasks on the task row without a join.
alter table tasks add column if not exists checklist jsonb not null default '[]'::jsonb;
alter table tasks add column if not exists estimated_minutes integer;

commit;
