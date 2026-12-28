"use client";

// The notes that are open or not saved yet. They live outside the components,
// so closing a note or leaving the page can't lose text: it stays on this
// device until the database has it.
import { useSyncExternalStore } from "react";
import { describeDbError, OFFLINE } from "@/lib/dbError";
import { runMutation, type DbResult } from "@/lib/mutate";
import { createNoteSaver, type NoteDb, type NoteDraft, type NoteReply, type NoteSaver, type OpenNote } from "@/lib/noteSaver";
import { draftNote, NOTE_SELECT, notesKey, withNote, type Note } from "@/lib/notes";
import type { NoteText } from "@/lib/noteText";
import { isOnlyHere, subscribeChanges } from "@/lib/offline/outbox";
import { newClientId } from "@/lib/offline/queue";
import { savedRowsEpoch } from "@/lib/savedRows";
import { explainDbError, sessionProblem } from "@/lib/sessionProblem";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

// ── On the device ────────────────────────────────────────────────────

/** Starts like the saved rows, so clearSavedRows() removes drafts too when signing out. */
const PREFIX = "sb-data:v1:noteDraft:";

export function keepDraft(userId: string, id: string, draft: NoteDraft | null, epoch = savedRowsEpoch()): boolean {
  // Signed out in the meantime: don't write the old user's text back.
  if (epoch !== savedRowsEpoch()) return false;
  try {
    const key = `${PREFIX}${userId}:${id}`;
    if (draft) window.localStorage.setItem(key, JSON.stringify(draft));
    else window.localStorage.removeItem(key);
    return true;
  } catch {
    return false; // full or blocked: the text is only in memory
  }
}

function parseDraft(raw: string | null): NoteDraft | null {
  try {
    const draft = JSON.parse(raw ?? "null") as NoteDraft | null;
    const complete = draft && [draft.id, draft.title, draft.body].every((part) => typeof part === "string");
    return complete ? { ...draft, base: draft.base ?? null } : null;
  } catch {
    return null;
  }
}

export function readDrafts(userId: string): NoteDraft[] {
  const drafts: NoteDraft[] = [];
  try {
    const store = window.localStorage;
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i) ?? "";
      const draft = key.indexOf(`${PREFIX}${userId}:`) === 0 ? parseDraft(store.getItem(key)) : null;
      if (draft) drafts.push(draft);
    }
  } catch {
    // Storage is blocked, so nothing was kept.
  }
  return drafts;
}

// ── In the database ──────────────────────────────────────────────────

function noteDb(userId: string): NoteDb {
  async function write(
    change: (list: Note[] | undefined) => Note[],
    request: () => PromiseLike<DbResult<Note[]>>
  ): Promise<NoteReply> {
    const res = await runMutation<Note[], Note[]>({
      key: notesKey(userId),
      optimistic: change,
      request,
      // No rows back is an answer here: someone else was first.
      expectData: false,
      // The note itself shows what went wrong.
      toastOnError: false,
    });
    return res.ok ? { note: res.data?.[0] ?? null } : { problem: res.error };
  }

  return {
    insert: (id, text) =>
      write(
        (list) => withNote(list, draftNote(id, text)),
        () =>
          supabase
            .from("notes")
            .upsert({ id, user_id: userId, ...text }, { onConflict: "id", ignoreDuplicates: true })
            .select(NOTE_SELECT)
      ),
    update: (id, text, updatedAt) =>
      write(
        (list) =>
          (list ?? []).map((n) =>
            n.id === id ? { ...n, ...text, updated_at: new Date().toISOString(), found_again: false } : n
          ),
        () => supabase.from("notes").update(text).eq("id", id).eq("updated_at", updatedAt).select(NOTE_SELECT)
      ),
    async read(id) {
      try {
        const { data, error } = await supabase.from("notes").select(NOTE_SELECT).eq("id", id);
        if (error) return { problem: describeDbError(error, await explainDbError(error)) };
        if (data.length) return { note: data[0] as Note };
        // Signed out looks the same as deleted.
        const problem = await sessionProblem();
        return problem ? { problem: problem.message } : { note: null };
      } catch (e) {
        return { problem: describeDbError(e) };
      }
    },
  };
}

// ── Open notes ───────────────────────────────────────────────────────

interface Entry {
  saver: NoteSaver;
  isOpen: boolean;
}

const entries: Record<string, Entry> = {};
const listeners: (() => void)[] = [];
/** Closed notes that are only on this device so far. */
let unsaved: OpenNote[] = [];

function changed(id: string) {
  const entry = entries[id];
  // Nothing left to do for it.
  if (entry && !entry.isOpen && !entry.saver.isUnsaved()) delete entries[id];
  // While typing, only the open note needs to know, not the whole list behind it.
  if (!entry?.isOpen) {
    unsaved = Object.keys(entries)
      .filter((key) => !entries[key].isOpen)
      .map((key) => entries[key].saver.view());
  }
  listeners.slice().forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.push(listener);
  return () => {
    listeners.splice(listeners.indexOf(listener), 1);
  };
}

function start(userId: string, draft: NoteDraft, isOpen: boolean): NoteSaver {
  const { id } = draft;
  const epoch = savedRowsEpoch();
  const saver = createNoteSaver({
    draft,
    db: noteDb(userId),
    // A note that still waits to be added can't be found there, which looks like deleted.
    offline: () => (navigator.onLine === false || isOnlyHere("notes", id) ? OFFLINE.message : null),
    keep: (kept) => keepDraft(userId, id, kept, epoch),
    onChange: () => changed(id),
  });
  entries[id] = { saver, isOpen };
  return saver;
}

/** Opens a note for editing, with the text that wasn't saved yet if there is some. */
export function openNote(userId: string, note: Note): NoteSaver {
  const known = entries[note.id];
  if (known) {
    known.isOpen = true;
    changed(note.id);
    return known.saver;
  }
  const { id, title, body, updated_at } = note;
  const draft = readDrafts(userId).filter((d) => d.id === id)[0];
  const saver = start(userId, draft ?? { id, title, body, base: { title, body, updated_at } }, true);
  if (draft) void saver.flush();
  return saver;
}

/** A new note. Nothing is saved until something is typed. */
export function openNewNote(userId: string, text: NoteText = { title: "", body: "" }): NoteSaver {
  const saver = start(userId, { id: newClientId(), title: "", body: "", base: null }, true);
  if (text.title || text.body) saver.type(text);
  return saver;
}

/** Saves what is left. It keeps trying after the note has closed. */
export function closeNote(saver: NoteSaver) {
  const entry = entries[saver.id];
  if (!entry) return;
  entry.isOpen = false;
  changed(saver.id);
  void saver.flush();
}

/** Forgets unsaved text. Resolves to true if the note is in the database and still has to be deleted there. */
export async function dropNote(id: string): Promise<boolean> {
  const entry = entries[id];
  if (!entry) return true;
  delete entries[id];
  changed(id);
  return entry.saver.drop();
}

/** Sends the text that couldn't be saved before the app was closed. */
export function resumeNotes(userId: string) {
  readDrafts(userId).forEach((draft) => {
    if (entries[draft.id]) return;
    const saver = start(userId, draft, false);
    changed(draft.id);
    void saver.flush();
  });
}

const NONE: OpenNote[] = [];

/** Closed notes whose text isn't in the database yet. */
export function useUnsavedNotes(): OpenNote[] {
  return useSyncExternalStore(
    subscribe,
    () => unsaved,
    () => NONE
  );
}

/** The live text and state of an open note. */
export function useOpenNote(saver: NoteSaver): OpenNote {
  return useSyncExternalStore(subscribe, saver.view, saver.view);
}

if (typeof window !== "undefined") {
  const flushAll = () => Object.keys(entries).forEach((id) => void entries[id]?.saver.flush());
  window.addEventListener("online", flushAll);
  window.addEventListener("offline", flushAll);
  // The note may have been added by now.
  subscribeChanges(flushAll);
  // The phone may close the app any time after this.
  window.addEventListener("pagehide", flushAll);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAll();
  });
}
