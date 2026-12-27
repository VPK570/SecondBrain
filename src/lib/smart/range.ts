// Reads which stretch of time a question is about.
import * as chrono from "chrono-node";
import { dayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { addDays, atTime, clock, dayText, minutesOf, prepare } from "./when";

export interface Range {
  from: Date;
  to: Date;
  /** "on Thursday afternoon", "this week" */
  label: string;
  /** Every local day it touches. */
  days: string[];
  /** One moment ("at 5") rather than a stretch. */
  moment: boolean;
  /** Only some hours of the day. */
  part: boolean;
}

const PARTS: Record<string, [number, number]> = {
  morning: [5 * 60, 12 * 60],
  afternoon: [12 * 60, 17 * 60],
  evening: [17 * 60, 22 * 60],
  night: [18 * 60, 24 * 60],
};
const NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Monday of the week `day` is in. */
export const weekStart = (day: Date) => addDays(day, -((day.getDay() + 6) % 7));

function span(first: Date, last: Date, label: string): Range {
  const days: string[] = [];
  for (let d = first; d <= last && days.length < 62; d = addDays(d, 1)) days.push(dayKey(d));
  return { from: first, to: addDays(last, 1), label, days, moment: false, part: false };
}

/**
 * The time a question mentions, or null when it mentions none. With `past`,
 * "Monday" is the last one instead of the next one.
 */
export function readRange(text: string, now: Date, past = false): Range | null {
  const t = ` ${text.toLowerCase().replace(/\b(?:right )?now\b/g, "")} `;
  const today = parseLocalDate(dayKey(now));

  const week = t.match(/\b(this|next|last|past|the) week\b/);
  if (week && !/weekend/.test(t)) {
    const shift = week[1] === "next" ? 7 : week[1] === "last" ? -7 : 0;
    const monday = addDays(weekStart(today), shift);
    return span(monday, addDays(monday, 6), week[1] === "next" ? "next week" : week[1] === "last" ? "last week" : "this week");
  }
  if (/\bweekend\b/.test(t)) {
    const saturday = addDays(weekStart(today), 5 + (/\bnext weekend/.test(t) ? 7 : past && today.getDay() % 6 !== 0 ? -7 : 0));
    return span(saturday, addDays(saturday, 1), /\bnext weekend/.test(t) ? "next weekend" : past && saturday < today && today.getDay() !== 0 ? "last weekend" : "this weekend");
  }
  const month = t.match(/\b(this|next|last) month\b/);
  if (month) {
    const m = now.getMonth() + (month[1] === "next" ? 1 : month[1] === "last" ? -1 : 0);
    return span(new Date(now.getFullYear(), m, 1), new Date(now.getFullYear(), m + 1, 0), `${month[1]} month`);
  }
  const recent = t.match(/\b(?:last|past) (\d{1,2}|few|couple of) days\b/);
  if (recent) return span(addDays(today, 1 - (Number(recent[1]) || 3)), today, "the last few days");

  const day = readDay(t, today, now, past);
  const partName = /\b(morning|afternoon|evening|night)\b/.exec(t)?.[1] ?? (/\btonight\b/.test(t) ? "night" : null);
  const hours = readHours(t, now);
  if (!day && !partName && !hours) return null;

  const at = day ?? today;
  const key = dayKey(at);
  const said = dayText(key, now);
  const name = /^[A-Z]/.test(said) ? `on ${said}` : said;
  if (hours) {
    let [from, to] = hours.range;
    // "am I free at 9?" in the afternoon is about tonight or tomorrow, never this morning.
    let on = key;
    if (!day && !past && atTime(key, to) <= now) on = dayKey(addDays(today, 1));
    if (hours.kind === "after") to = 24 * 60;
    if (hours.kind === "before") from = !day || key === dayKey(today) ? Math.min(minutesOf(now), to) : 8 * 60;
    const words = hours.kind === "at" ? `at ${clock(hours.range[0])}` : hours.kind === "between" ? `from ${clock(from)} to ${clock(to)}` : `${hours.kind} ${clock(hours.kind === "after" ? from : to)}`;
    return { from: atTime(on, from), to: atTime(on, to), label: `${on === key ? name : dayText(on, now)} ${words}`, days: [on], moment: hours.kind === "at", part: true };
  }
  if (partName) {
    const [from, to] = PARTS[partName];
    const label = name === "today" ? (partName === "night" ? "tonight" : `this ${partName}`) : `${name} ${partName}`;
    return { from: atTime(key, from), to: atTime(key, to), label, days: [key], moment: false, part: true };
  }
  return span(at, at, name);
}

function readDay(t: string, today: Date, now: Date, past: boolean): Date | null {
  if (/\bday after (?:tomorrow|tmrw)\b/.test(t)) return addDays(today, 2);
  if (/\bday before yesterday\b/.test(t)) return addDays(today, -2);
  if (/\b(?:tom+or+ows?|tmrw|tmr)\b/.test(t)) return addDays(today, 1);
  if (/\byesterday\b/.test(t)) return addDays(today, -1);
  if (/\b(?:today|tonight|todays|this (?:morning|afternoon|evening))\b/.test(t)) return today;

  const m = t.match(/\b(next |last |on |this |by )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thurs?|thu|fri|sat)s?\b/);
  if (m) {
    const wanted = NAMES.indexOf(m[2].slice(0, 3));
    const ahead = (wanted - today.getDay() + 7) % 7;
    if (past || m[1] === "last ") return addDays(today, ahead === 0 ? (m[1] === "last " ? -7 : 0) : ahead - 7);
    // "Next Friday" said on a Wednesday is the one after this Friday.
    if (m[1] === "next ") return addDays(weekStart(today), 7 + ((wanted + 6) % 7));
    return addDays(today, ahead);
  }

  const found = chrono.parse(prepare(t.trim(), now), now, { forwardDate: !past })[0];
  if (!found || !(found.start.isCertain("day") || found.start.isCertain("month")) || found.start.isCertain("hour")) return null;
  const date = found.start.date();
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

type Hours = { kind: "at" | "after" | "before" | "between"; range: [number, number] };

/** "at 5", "after 6pm", "between 2 and 4" */
function readHours(t: string, now: Date): Hours | null {
  const time = "(\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm)?|noon)";
  const read = (words: string): number | null => {
    const start = chrono.parse(prepare(words === "noon" ? "at 12pm" : `at ${words.trim()}`, now), now)[0]?.start;
    return start?.isCertain("hour") ? minutesOf(start.date()) : null;
  };
  const two = t.match(new RegExp(`\\b(?:between|from)\\s+${time}\\s+(?:and|to|till|until)\\s+${time}\\b`)) ?? t.match(/\b(\d{1,2})\s?-\s?(\d{1,2}\s*(?:am|pm))\b/);
  if (two) {
    const to = read(two[2]);
    // "2 to 4pm": the first one is in the same half of the day.
    const from = read(/am|pm|:|noon/.test(two[1]) || !/pm/.test(two[2]) ? two[1] : `${two[1]}pm`);
    if (from !== null && to !== null && to > from) return { kind: "between", range: [from, to] };
  }
  const one = t.match(new RegExp(`\\b(at|after|before|until|till|by|around)\\s+${time}(?=[\\s?!.,])`));
  if (!one) return null;
  const at = read(one[2]);
  if (at === null) return null;
  if (one[1] === "after") return { kind: "after", range: [at, 24 * 60] };
  if (/before|until|till|by/.test(one[1])) return { kind: "before", range: [0, at] };
  return { kind: "at", range: [at, at + 30] };
}
