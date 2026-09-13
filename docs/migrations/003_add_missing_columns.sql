-- =====================================================
-- Add missing columns that the code queries for
-- Run in Supabase SQL Editor
-- =====================================================

-- 1. projects.notes — JSONB for project-level notes (BlockNote editor)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS notes jsonb DEFAULT '[]'::jsonb;

-- 2. tasks.priority — text with check constraint
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority text DEFAULT 'low'
  CHECK (priority IN ('low', 'medium', 'high'));

-- 3. tasks.updated_at — timestamp, auto-set on update
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone
  DEFAULT timezone('utc'::text, now()) NOT NULL;

-- 4. Auto-update updated_at on task changes
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tasks_updated_at ON tasks;
CREATE TRIGGER tasks_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();
