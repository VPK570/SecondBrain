-- =====================================================
-- SecondBrain — idempotent offline captures
-- Each capture made on a device gets a random client_id. Retrying the same
-- capture after a flaky connection hits the unique index instead of
-- creating a duplicate. Run in Supabase SQL Editor. Idempotent.
-- =====================================================

alter table tasks add column if not exists client_id uuid;
alter table inbox_items add column if not exists client_id uuid;

create unique index if not exists tasks_user_client_id_key
  on tasks (user_id, client_id) where client_id is not null;
create unique index if not exists inbox_items_user_client_id_key
  on inbox_items (user_id, client_id) where client_id is not null;
