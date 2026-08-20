-- =====================================================
-- Add priority column to tasks table
-- Run in Supabase SQL Editor if migration 001 was already applied
-- =====================================================

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority text DEFAULT 'low';
