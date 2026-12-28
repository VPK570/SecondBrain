"use client";

import { loadPages } from "@/lib/rows";
import { runMutation } from "@/lib/mutate";
import { splitNote, TITLE_MAX } from "@/lib/noteText";
import { add, edit, remove } from "@/lib/offline/changes";
import { newClientId } from "@/lib/offline/queue";
import type { InboxItem } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import { useTable } from "@/lib/useTable";

const supabase = createClient();

export interface Note {
  id: string;
  /** Can be empty. noteTitle() in noteText.ts says what to show then. */
  title: string;
  /** Plain text. Never show it as HTML. */
  body: string;
  pinned: boolean;
  created_at: string;
  /** When the text last changed. Pinning doesn't count. */
  updated_at: string;
  /** Kept from the inbox long ago, when no page showed it, and not edited since. */
  found_again?: boolean;
}

export type NotePatch = Partial<Pick<Note, "title" | "body" | "pinned">>;

export const NOTE_SELECT = "id, title, body, pinned, found_again, created_at, updated_at";

export const notesKey = (userId: string) => `notes:${userId}`;

export function useNotes(userId?: string) {
  const state = useTable<Note>("notes", "notes", userId, (id) =>
    loadPages<Note>((from, to) =>
      supabase
        .from("notes")
        .select(NOTE_SELECT)
        .eq("user_id", id)
        .order("pinned", { ascending: false })
        .order("updated_at", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { notes: state.rows, ...state };
}

/** A note as it looks before the database has answered. */
export function draftNote(id: string, text: { title: string; body: string }, pinned = false): Note {
  const now = new Date().toISOString();
  return { id, ...text, pinned, created_at: now, updated_at: now };
}

export const withNote = (list: Note[] | undefined, note: Note) =>
  [note].concat((list ?? []).filter((n) => n.id !== note.id));

/** Without a title, the first line of the body becomes the title. Shows a message only when it fails. */
export async function createNote(
  userId: string,
  fields: { title?: string; body: string; pinned?: boolean }
): Promise<Note | null> {
  const title = fields.title?.trim() ?? "";
  const fits = title && title.length <= TITLE_MAX;
  const text = fits ? { title, body: fields.body } : splitNote(title ? `${title}\n${fields.body}` : fields.body);
  const note = draftNote(newClientId(), text, fields.pinned);
  const res = await runMutation<Note[], Note[]>({
    key: notesKey(userId),
    optimistic: (list) => withNote(list, note),
    request: () =>
      supabase
        .from("notes")
        .insert({ id: note.id, user_id: userId, ...text, pinned: note.pinned })
        .select(NOTE_SELECT),
    offline: [add(userId, "notes", note.id, { ...text, pinned: note.pinned })],
    errorMsg: "Couldn't save the note",
  });
  if (!res.ok) return null;
  return res.waits ? note : (res.data?.[0] ?? null);
}

/**
 * Changes a note, whatever it says now. The note editor doesn't use this for
 * text: noteSaver.ts checks that no other device changed it first.
 */
export async function updateNote(userId: string, note: Note, patch: NotePatch): Promise<Note | null> {
  const textChanged =
    (patch.title !== undefined && patch.title !== note.title) || (patch.body !== undefined && patch.body !== note.body);
  const now = textChanged ? { updated_at: new Date().toISOString(), found_again: false } : {};
  const res = await runMutation<Note[], Note[]>({
    key: notesKey(userId),
    optimistic: (list) => (list ?? []).map((n) => (n.id === note.id ? { ...n, ...patch, ...now } : n)),
    request: () => supabase.from("notes").update(patch).eq("id", note.id).select(NOTE_SELECT),
    offline: [edit(userId, "notes", note.id, patch)],
    errorMsg: "Couldn't change the note",
  });
  if (!res.ok) return null;
  return res.waits ? { ...note, ...patch, ...now } : (res.data?.[0] ?? null);
}

/** Ask first. This can't be undone. */
export async function deleteNote(userId: string, note: Pick<Note, "id">): Promise<boolean> {
  const res = await runMutation<Note[]>({
    key: notesKey(userId),
    optimistic: (list) => (list ?? []).filter((n) => n.id !== note.id),
    request: () => supabase.from("notes").delete().eq("id", note.id).select("id"),
    offline: [remove(userId, "notes", note.id)],
    errorMsg: "Couldn't delete the note",
  });
  return res.ok;
}

/** Makes a note from an inbox item. One item makes one note, so trying again is safe. */
export async function createNoteFromInbox(
  userId: string,
  item: Pick<InboxItem, "id" | "body">
): Promise<Pick<Note, "id"> | null> {
  const id = newClientId();
  const text = splitNote(item.body);
  const res = await runMutation<Note[], { id: string }[]>({
    request: async () => {
      const made = await supabase
        .from("notes")
        .upsert(
          { id, user_id: userId, ...text, source_inbox_id: item.id },
          { onConflict: "source_inbox_id", ignoreDuplicates: true }
        )
        .select("id");
      if (made.error || made.data?.length) return made;
      // An earlier try got through after all.
      return supabase.from("notes").select("id").eq("source_inbox_id", item.id);
    },
    offline: [add(userId, "notes", id, { ...text, source_inbox_id: item.id })],
    revalidateKeys: [notesKey(userId)],
    errorMsg: "Couldn't keep it as a note",
  });
  if (!res.ok) return null;
  return res.waits ? { id } : (res.data?.[0] ?? null);
}
