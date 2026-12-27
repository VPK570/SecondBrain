// Searching everything at once: how well a thing matches, and in what order the
// matches come. Pure, so it is instant, works offline and can be tested.

export type SearchType = "task" | "note" | "project" | "habit" | "inbox" | "subject" | "event" | "page";

/** One thing that can be found. */
export interface SearchDoc {
  type: SearchType;
  id: string;
  title: string;
  /** More text to look in: the body of a note, the project of a task. */
  text?: string;
  /** When it was last touched, as ISO time. Newer comes first. */
  at?: string | null;
  done?: boolean;
}

/** Capitals and accents don't matter: "Résumé" and "resume" are the same. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function searchWords(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

/** Letters and digits of any script. ES5 has no \p{L}, so everything past the Latin punctuation counts. */
function isWordChar(char: string): boolean {
  if (/[a-z0-9]/.test(char)) return true;
  return char > "\u00bf" && !/[\u2000-\u206f\u3000-\u303f]/.test(char);
}

const NONE = 9;

/** 1 when `needle` starts a word in `text`, 2 when it is inside one, NONE when it isn't there. Both already folded. */
function place(text: string, needle: string): number {
  let found = NONE;
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) {
    if (i === 0 || !isWordChar(text.charAt(i - 1))) return 1;
    found = 2;
  }
  return found;
}

/** The same for title and text together. Anything in the title beats the text. */
function placeIn(title: string, text: string, needle: string): number {
  const inTitle = place(title, needle);
  if (inTitle !== NONE) return inTitle;
  const inText = place(text, needle);
  return inText === NONE ? NONE : inText + 2;
}

/**
 * How well it matches, lower is better, or null when it doesn't. Exact title 0,
 * start of a word in the title 1, inside a word 2, then 3 and 4 for the rest of
 * the text. Words that are all there but not next to each other count half worse.
 */
export function matchRank(query: string, title: string, text = ""): number | null {
  const words = searchWords(query);
  if (!words.length) return null;
  const foldedTitle = searchWords(title).join(" ");
  const foldedText = searchWords(text).join(" ");
  const phrase = words.join(" ");
  if (foldedTitle === phrase) return 0;

  const whole = placeIn(foldedTitle, foldedText, phrase);
  if (words.length === 1) return whole === NONE ? null : whole;
  const apart = Math.max(...words.map((word) => placeIn(foldedTitle, foldedText, word))) + 0.5;
  const best = Math.min(whole, apart);
  return best >= NONE ? null : best;
}

/** True when every word of the query is somewhere in these texts. */
export function matchesAll(query: string, ...texts: string[]): boolean {
  const all = fold(texts.join("\n"));
  return searchWords(query).every((word) => all.indexOf(word) >= 0);
}

const time = (doc: SearchDoc) => (doc.at ? Date.parse(doc.at) || 0 : 0);

/** The best matches first: by how well they match, then open before finished, then newest. */
export function rankDocs<T extends SearchDoc>(docs: T[], query: string, limit = 50): T[] {
  const hits: { doc: T; rank: number; at: number }[] = [];
  docs.forEach((doc) => {
    const rank = matchRank(query, doc.title, doc.text);
    if (rank !== null) hits.push({ doc, rank, at: time(doc) });
  });
  hits.sort((a, b) => a.rank - b.rank || Number(Boolean(a.doc.done)) - Number(Boolean(b.doc.done)) || b.at - a.at);
  return hits.slice(0, limit).map((hit) => hit.doc);
}

/** What was touched last and isn't finished, to show before anything is typed. */
export function recentDocs<T extends SearchDoc>(docs: T[], limit = 6): T[] {
  return docs
    .filter((doc) => !doc.done && time(doc) > 0)
    .sort((a, b) => time(b) - time(a))
    .slice(0, limit);
}

/** Text for an `ilike` pattern, so that % and _ only match themselves. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}
