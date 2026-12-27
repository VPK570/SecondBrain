// The text side of notes: titles, previews, links, order. Pure, so it can be tested.
import type { Note } from "@/lib/notes";
import type { OpenNote } from "@/lib/noteSaver";
import { matchesAll } from "@/lib/search";

/** The limits in 017_notes.sql. */
export const TITLE_MAX = 300;
export const BODY_MAX = 100_000;

/** A first line up to this long is a title. A longer one is a paragraph. */
const TITLE_LINE = 120;

export interface NoteText {
  title: string;
  body: string;
}

/** Cuts at a word, with "…" when something was left out. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

/** Makes a title and a body out of one piece of text. Nothing is lost: a title that had to be cut is also in the body. */
export function splitNote(text: string): NoteText {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  const end = clean.indexOf("\n");
  const line = end < 0 ? clean : clean.slice(0, end);
  if (line.length > TITLE_LINE) return { title: shorten(line, 60), body: clean };
  return { title: line.trim(), body: clean.slice(line.length).replace(/^\n+/, "") };
}

const firstLine = (text: string) => text.trim().split("\n")[0].trim();

/** What to call a note in a list. A note may have no title of its own. */
export function noteTitle(note: NoteText): string {
  return note.title.trim() || shorten(firstLine(note.body), 80) || "Empty note";
}

/** The start of the text on one line, without what noteTitle() already shows. */
export function notePreview(note: NoteText): string {
  const body = note.body.trim();
  const line = firstLine(body);
  const rest = note.title.trim() || line.length > 80 ? body : body.slice(line.length);
  return rest.slice(0, 400).replace(/\s+/g, " ").trim().slice(0, 200);
}

/** Pinned first, then the one that changed last. */
export function sortNotes<T extends Note>(notes: T[]): T[] {
  return notes
    .slice()
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.updated_at) - Date.parse(a.updated_at));
}

/** `unsaved`: this text is only on this device so far. */
export type ListedNote = Note & { unsaved?: boolean };

/** The list with text that isn't in the database yet, so nothing seems to be gone. */
export function withUnsaved(notes: Note[], unsaved: OpenNote[], now = new Date()): ListedNote[] {
  if (!unsaved.length) return notes;
  const at = now.toISOString();
  const list = unsaved.map(({ id, title, body }): ListedNote => {
    const known = notes.filter((note) => note.id === id)[0] ?? { id, pinned: false, created_at: at };
    return { ...known, title, body, updated_at: at, found_again: false, unsaved: true };
  });
  return list.concat(notes.filter((note) => !unsaved.some(({ id }) => id === note.id)));
}

/** Notes that have every word of `query`, in the order they came. */
export function filterNotes<T extends Note>(notes: T[], query: string): T[] {
  return query.trim() ? notes.filter((note) => matchesAll(query, note.title, note.body)) : notes;
}

const LINK = /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+\.[^\s<>"]+/gi;

/** Web addresses in a text, each one once. Only http and https, so nothing else can be opened. */
export function findLinks(text: string): { href: string; label: string }[] {
  const seen: Record<string, true> = {};
  const links: { href: string; label: string }[] = [];
  (text.match(LINK) ?? []).forEach((match) => {
    // The end of a sentence isn't part of the address, nor is a bracket opened before it.
    let label = match.replace(/[.,;:!?'’”*\]}]+$/, "");
    while (label.charAt(label.length - 1) === ")" && label.indexOf("(") < 0) {
      label = label.slice(0, -1).replace(/[.,;:!?]+$/, "");
    }
    const href = /^https?:/i.test(label) ? label : `https://${label}`;
    if (!/^https?:\/\/[^/?#]/i.test(href) || seen[href]) return;
    seen[href] = true;
    links.push({ href, label: label.replace(/^(https?:\/\/)?(www\.)?/i, "").replace(/\/$/, "") });
  });
  return links;
}

/** For the clipboard. */
export function noteAsText(note: NoteText): string {
  return [note.title.trim(), note.body.trim()].filter(Boolean).join("\n\n");
}

const TASK_TITLE_MAX = 200;

/** A task's title and details for a piece of text. Details hold whatever the title couldn't. */
export function textToTask(text: NoteText): { title: string; details: string } {
  const { title, body } = text.title.trim() ? { title: text.title.trim(), body: text.body.trim() } : splitNote(text.body);
  if (title.length <= TASK_TITLE_MAX) return { title, details: body };
  return { title: shorten(title, TASK_TITLE_MAX), details: noteAsText({ title, body }) };
}
