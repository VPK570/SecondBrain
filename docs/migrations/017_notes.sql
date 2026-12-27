-- =====================================================
-- SecondBrain — notes
-- Run in Supabase SQL Editor, after 008_mobile_foundation.sql.
-- Idempotent: safe to re-run.
--
-- It also brings back old notes. "Keep as note" in the inbox used to only mark
-- the inbox item (state 'converted', type 'note', no task), and no page showed
-- those. They are copied here once. Nothing is removed from inbox_items.
-- =====================================================

begin;

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 300),
  body text not null default '' check (char_length(body) <= 100000), -- plain text
  pinned boolean not null default false,
  -- One of the old notes brought back below, and not edited since.
  found_again boolean not null default false,
  -- The inbox item it was made from. Unique, so one item makes one note.
  source_inbox_id uuid unique references inbox_items(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists notes_user_updated_idx on notes (user_id, updated_at desc);

alter table notes enable row level security;
drop policy if exists "Users can CRUD their own notes" on notes;
create policy "Users can CRUD their own notes"
  on notes for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on table public.notes to authenticated;
grant all on table public.notes to service_role;

-- updated_at is when the text last changed. Pinning doesn't count: it must not
-- move a note up the list, or look like an edit made on another device.
create or replace function public.maintain_note()
returns trigger
language plpgsql
as $$
begin
  if new.title is distinct from old.title or new.body is distinct from old.body then
    new.updated_at = now();
    new.found_again = false;
  else
    new.updated_at = old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists notes_updated_at on notes;
create trigger notes_updated_at
  before update on notes
  for each row execute function public.maintain_note();

-- Remembers on the inbox item that it was made into a note, even after that
-- note is deleted. Without this, running the file again would bring it back.
alter table inbox_items add column if not exists note_made_at timestamp with time zone;

create or replace function public.mark_inbox_item_noted()
returns trigger
language plpgsql
as $$
begin
  update inbox_items set note_made_at = now()
  where id = new.source_inbox_id and user_id = new.user_id;
  return null;
end;
$$;

drop trigger if exists notes_mark_inbox_item on notes;
create trigger notes_mark_inbox_item
  after insert on notes
  for each row when (new.source_inbox_id is not null)
  execute function public.mark_inbox_item_noted();

-- Copy the old notes. The first line becomes the title and the rest the text,
-- the same way splitNote() does it in src/lib/noteText.ts.
with kept as (
  select i.id, i.user_id, i.created_at, i.processed_at,
         btrim(replace(i.body, E'\r\n', E'\n'), E' \t\r\n') as body
  from inbox_items i
  where i.state = 'converted'
    and i.suggested_type = 'note'
    and i.converted_task_id is null
    and i.note_made_at is null
    -- "Sort with AI" leaves the same marks on the item it sorted, but what it
    -- made of it is already in the inbox, with the item's text as "transcript".
    and not (
      i.extracted_data ->> 'ai_processed' is distinct from 'true'
      and exists (
        select 1 from inbox_items made
        where made.user_id = i.user_id
          and made.extracted_data ->> 'ai_processed' = 'true'
          and made.extracted_data ->> 'transcript' = btrim(i.body, E' \t\r\n')
      )
    )
),
lines as (
  select kept.*, split_part(body, E'\n', 1) as line from kept
)
insert into notes (user_id, title, body, found_again, source_inbox_id, created_at, updated_at)
select
  user_id,
  case
    when char_length(line) <= 120 then rtrim(line, E' \t')
    else regexp_replace(left(line, 60), '\s+\S*$', '') || '…'
  end,
  case
    when char_length(line) <= 120 then ltrim(substr(body, char_length(line) + 1, 100000), E'\n')
    else left(body, 100000)
  end,
  true,
  id,
  created_at,
  coalesce(processed_at, created_at)
from lines
on conflict (source_inbox_id) do nothing;

-- Live updates.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notes'
    )
  then
    alter publication supabase_realtime add table notes;
  end if;
end $$;

commit;
