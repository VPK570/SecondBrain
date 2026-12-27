// Saves one note while it is being typed, without React or Supabase so it can
// be tested. noteDrafts.ts connects it to the database and the device.
//
// The rule: a save says which version it was typed on top of, and the database
// refuses it when the note has changed since. Then we look at what is there. If
// that is something we sent ourselves (the answer got lost), we carry on. If it
// came from another device, the person decides.
import type { Note } from "@/lib/notes";
import type { NoteText } from "@/lib/noteText";

export const SAVE_AFTER_MS = 900;
const RETRY_MS = [5_000, 20_000, 60_000, 300_000];
const MAX_ROUNDS = 6;

export type SaveState =
  /** A new note with nothing in it. */
  | "new"
  | "saved"
  /** Still typing, or on its way. */
  | "saving"
  /** Only on this device. `problem` says why. */
  | "failed"
  /** Another device changed it too. `theirs` is that version. */
  | "conflict"
  /** Another device deleted it. */
  | "deleted";

export interface OpenNote extends NoteText {
  id: string;
  state: SaveState;
  problem: string | null;
  theirs: Note | null;
  /** The database has it, in some version. */
  onServer: boolean;
  /** Goes up when text from another device replaced the text shown. */
  refreshed: number;
  /** False when the unsaved text didn't fit on the device either. */
  isKept: boolean;
}

/** The version in the database that the text was typed on top of. */
export type NoteBase = NoteText & { updated_at: string };

/** What has to survive the app being closed. */
export interface NoteDraft extends NoteText {
  id: string;
  /** Null when the note isn't in the database yet. */
  base: NoteBase | null;
}

/** `note: null` from insert means the id is taken, from update that this version is gone, from read that there is no such note. */
export type NoteReply = { note: Note | null } | { problem: string };

export interface NoteDb {
  insert(id: string, text: NoteText): Promise<NoteReply>;
  update(id: string, text: NoteText, updatedAt: string): Promise<NoteReply>;
  read(id: string): Promise<NoteReply>;
}

export interface SaverOptions {
  draft: NoteDraft;
  db: NoteDb;
  /** Null when online, else what to say. */
  offline: () => string | null;
  /** Keep the draft on the device, or remove it with null. False when that didn't work. */
  keep: (draft: NoteDraft | null) => boolean;
  onChange: () => void;
}

export interface NoteSaver {
  id: string;
  view: () => OpenNote;
  isUnsaved: () => boolean;
  type: (text: NoteText) => void;
  /** Save now instead of in a moment. */
  flush: () => Promise<void>;
  /** The newest version from the list. Shown only when nothing here is unsaved. */
  incoming: (note: Note) => void;
  /** After "conflict" or "deleted": save this text anyway. */
  keepMine: () => Promise<void>;
  /** After "conflict": show the other version and forget this text. */
  takeTheirs: () => void;
  /** Forget the text. Resolves when nothing is on its way any more, to true if the note is in the database. */
  drop: () => Promise<boolean>;
}

const textOf = ({ title, body }: NoteText): NoteText => ({ title, body });
const sameText = (a: NoteText, b: NoteText) => a.title === b.title && a.body === b.body;
const isBlank = (text: NoteText) => !text.title.trim() && !text.body.trim();

export function createNoteSaver({ draft, db, offline, keep, onChange }: SaverOptions): NoteSaver {
  const { id } = draft;
  let now = textOf(draft);
  let base = draft.base;
  /** Sent, but the answer may have been lost. */
  let tried: NoteText[] = [];
  let theirs: Note | null = null;
  let refreshed = 0;
  let fails = 0;
  let isKept = true;
  let hurry = false;
  let dropped = false;
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const isUnsaved = () => (base ? !sameText(now, base) : !isBlank(now));
  const settled = (): SaveState => (base ? "saved" : "new");
  const show = (state: SaveState, problem: string | null = null): OpenNote => ({
    id,
    ...now,
    state,
    problem,
    theirs,
    onServer: base !== null,
    refreshed,
    isKept,
  });
  let shown = show(isUnsaved() ? "saving" : settled());

  function put(state: SaveState, problem?: string) {
    shown = show(state, problem);
    onChange();
  }

  function keepDraft() {
    isKept = keep(isUnsaved() || running ? { id, ...now, base } : null);
  }

  function saveIn(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), ms);
  }

  function failed(problem: string) {
    if (!offline()) saveIn(RETRY_MS[Math.min(fails++, RETRY_MS.length - 1)]);
    put("failed", problem);
  }

  function landed(note: Note) {
    base = { ...textOf(note), updated_at: note.updated_at };
    tried = [];
    fails = 0;
  }

  const isWaitingForChoice = () => shown.state === "conflict" || shown.state === "deleted";

  async function send(): Promise<void> {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const sent = now;
      tried.push(sent);
      const answer = base ? await db.update(id, sent, base.updated_at) : await db.insert(id, sent);
      if ("note" in answer && answer.note) landed(answer.note);
      if (dropped) return;
      if ("problem" in answer) return failed(answer.problem);

      if (!answer.note) {
        const there = await db.read(id);
        if (dropped) return;
        if ("problem" in there) return failed(there.problem);
        if (!there.note) return base ? put("deleted") : failed("The note couldn't be saved.");
        const text = there.note;
        const ours = tried.concat(now, base ?? []).some((version) => sameText(version, text));
        if (!ours) {
          theirs = text;
          return put("conflict");
        }
        landed(text);
      }

      if (!isUnsaved()) return put("saved");
      // More was typed in the meantime. Wait for a pause, unless the app is closing.
      if (answer.note && !hurry) {
        saveIn(SAVE_AFTER_MS);
        return put("saving");
      }
    }
    failed("The note keeps changing on another device.");
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    hurry = true;
    if (running) return running;
    if (dropped || !isUnsaved() || isWaitingForChoice()) return Promise.resolve();
    const problem = offline();
    if (problem) {
      failed(problem);
      return Promise.resolve();
    }
    put("saving");
    running = send().then(() => {
      running = null;
      if (!dropped) keepDraft();
    });
    return running;
  }

  return {
    id,
    view: () => shown,
    isUnsaved,
    type(text) {
      if (dropped) return;
      now = textOf(text);
      hurry = false;
      keepDraft();
      if (isWaitingForChoice()) return put(shown.state);
      if (!isUnsaved() && !running) {
        clearTimeout(timer);
        return put(settled());
      }
      const problem = offline();
      if (problem) return put("failed", problem);
      // A save that is running looks for newer text itself.
      if (!running) saveIn(SAVE_AFTER_MS);
      put("saving");
    },
    flush,
    incoming(note) {
      if (dropped || running || !base || isUnsaved() || isWaitingForChoice()) return;
      if (Date.parse(note.updated_at) <= Date.parse(base.updated_at)) return;
      const changed = !sameText(note, base);
      landed(note);
      if (!changed) return;
      now = textOf(note);
      refreshed++;
      put("saved");
    },
    keepMine() {
      base = shown.state === "deleted" ? null : theirs && { ...textOf(theirs), updated_at: theirs.updated_at };
      theirs = null;
      tried = [];
      put(isUnsaved() ? "saving" : settled());
      keepDraft();
      return flush();
    },
    takeTheirs() {
      if (!theirs) return;
      landed(theirs);
      now = textOf(theirs);
      theirs = null;
      refreshed++;
      put("saved");
      keepDraft();
    },
    async drop() {
      dropped = true;
      clearTimeout(timer);
      keep(null);
      await running;
      return base !== null;
    },
  };
}
