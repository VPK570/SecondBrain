// Finds the task, event, habit or note someone means by a few words.
import type { ThingRef } from "./types";

const FILLER = " the a an my our this that these those of for on at in to and with task tasks event habit thing ";

/** The words that count, in lower case. */
export function wordsOf(text: string): string[] {
  const all = text.toLowerCase().replace(/['’]s\b/g, "").replace(/['’]/g, "").split(/[^a-z0-9\u00c0-\uffff]+/).filter(Boolean);
  const kept = all.filter((w) => FILLER.indexOf(` ${w} `) === -1);
  return kept.length ? kept : all;
}

/** Letters added, dropped, changed or swapped to get from one word to the other. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        d[0][j] = j;
        continue;
      }
      const same = a[i - 1] === b[j - 1];
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const stem = (w: string) => (w.length > 3 ? w.replace(/(?:es|s)$/, "") : w);

/** 2: the same word. 1: probably a typo or a short form. 0: another word. */
function sameWord(typed: string, title: string): 0 | 1 | 2 {
  if (typed === title || stem(typed) === stem(title)) return 2;
  // People rarely get the first letter wrong, and digits are never a typo.
  if (typed.charAt(0) !== title.charAt(0) || /\d/.test(typed + title)) return 0;
  if (typed.length >= 4 && title.indexOf(typed) === 0) return 1;
  const swapped = typed.split("").sort().join("") === title.split("").sort().join("");
  const distance = editDistance(typed, title);
  if (typed.length < 5) return swapped && distance === 1 ? 1 : 0;
  return distance <= (typed.length >= 8 ? 2 : 1) ? 1 : 0;
}

export interface Match<T extends ThingRef> {
  item: T;
  /** 0 to 1: how much of the title was said. */
  cover: number;
  /** Every word was spelled as in the title. */
  spelled: boolean;
}

/** Items whose title has every word of `text`, best first. Equal ones keep the order they came in. */
export function findThings<T extends ThingRef>(text: string, items: T[]): Match<T>[] {
  const typed = wordsOf(text);
  if (!typed.length) return [];
  const found: Match<T>[] = [];
  items.forEach((item) => {
    const title = wordsOf(item.title);
    const used: Record<number, true> = {};
    let spelled = true;
    const all = typed.every((word) => {
      let best = -1;
      let score = 0;
      title.forEach((other, i) => {
        const s = used[i] ? 0 : sameWord(word, other);
        if (s > score) {
          score = s;
          best = i;
        }
      });
      if (score === 1) spelled = false;
      if (best !== -1) used[best] = true;
      return score > 0;
    });
    if (all) found.push({ item, cover: typed.length / title.length, spelled });
  });
  const rank = (m: Match<T>) => m.cover + (m.spelled ? 0.01 : 0);
  return found.map((m, i) => ({ m, i })).sort((a, b) => rank(b.m) - rank(a.m) || a.i - b.i).map(({ m }) => m);
}

export type Pick<T extends ThingRef> =
  | { kind: "one"; item: T; /** The whole title was said, or nearly. */ whole: boolean }
  | { kind: "some"; items: T[] }
  | { kind: "none" };

/** The one item that was meant, or the few it could be. */
export function pickThing<T extends ThingRef>(text: string, items: T[]): Pick<T> {
  const found = findThings(text, items);
  if (!found.length) return { kind: "none" };
  const [best, next] = found;
  const exact = best.cover === 1 && best.spelled;
  const nextExact = next && next.cover === 1 && next.spelled;
  if (next && (!exact || nextExact)) return { kind: "some", items: found.map((m) => m.item) };
  // A misspelled short word could be another word altogether.
  const guess = !best.spelled && wordsOf(text).join("").length < 5;
  return guess ? { kind: "some", items: [best.item] } : { kind: "one", item: best.item, whole: best.cover >= 0.6 };
}
