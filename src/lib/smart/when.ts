// Reads and writes days and times the way people say them.
import * as chrono from "chrono-node";
import { timedDueDate } from "@/lib/calendarSlots";
import { dayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { parseQuickAdd, type QuickAddProject, type QuickAddResult } from "@/lib/parseQuickAdd";
import { isAllDayValue } from "@/lib/recurrence";
import type { When } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

export const addDays = (day: Date, n: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n);
export const minutesOf = (at: Date) => at.getHours() * 60 + at.getMinutes();
/** That time on that day, by the clock on the wall. */
export const atTime = (day: string, minutes: number) => {
  const d = parseLocalDate(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes);
};

/** That moment as a due date. */
export const dueAt = (day: string, minutes: number) => timedDueDate(atTime(day, minutes).getTime());

// ── Showing ──────────────────────────────────────────────────────────

/** "5:00 pm" */
export function clock(at: Date | number): string {
  const total = typeof at === "number" ? at : minutesOf(at);
  const h = Math.floor(total / 60) % 24;
  return `${h % 12 || 12}:${pad(total % 60)} ${h < 12 ? "am" : "pm"}`;
}

/** "today", "tomorrow", "Friday" within a week, then "Fri 8 Jan". */
export function dayText(day: string, now: Date): string {
  const date = parseLocalDate(day);
  const today = parseLocalDate(dayKey(now));
  const away = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (away === 0) return "today";
  if (away === 1) return "tomorrow";
  if (away === -1) return "yesterday";
  if (away > 1 && away < 7) return date.toLocaleDateString("en-GB", { weekday: "long" });
  const year = date.getFullYear() === today.getFullYear() || Math.abs(away) < 180 ? undefined : "numeric";
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year }).replace(",", "");
}

/** "today 5:00 pm", or just the day when there is no time. */
export function whenText(when: When, now: Date): string {
  const day = when.day ? dayText(when.day, now) : "";
  return [day, when.minutes === null ? "" : clock(when.minutes)].filter(Boolean).join(" ");
}

/** The same for a stored due date. */
export function dueText(value: string, now: Date): string {
  if (isAllDayValue(value)) return dayText(value.slice(0, 10), now);
  const at = new Date(value);
  return whenText({ day: dayKey(at), minutes: minutesOf(at) }, now);
}

// ── Reading ──────────────────────────────────────────────────────────

/** Put inside a word to keep the date library from reading it as a date. */
const HIDDEN = "\uE000";
const unhide = (text: string) => text.replace(/\uE000/g, "");

const WEEKDAY = "mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const DAY_WORD = `today|tonight|tomorrow|tmrw|tmr|${WEEKDAY}`;
const UNIT = "s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|days?|weeks?|months?|years?";
const NOT_A_TIME = new RegExp(`^\\s*(?:%|(?:percent|x|k|km|kg|cm|rs|inr|usd|people|persons?|places|pages?|times|${UNIT})\\b)`, "i");
const HAS_HALF = /^\s*(?:am|pm|a\.m|p\.m)/i;

/** "5" could be morning or evening. Picks the one a person most likely means. */
function guessHalf(hour: number, minute: number, text: string, now: Date, anyDay: boolean): "am" | "pm" {
  if (/\b(morning|breakfast|wake|waking|alarm|sunrise)\b/i.test(text)) return "am";
  if (/\b(evening|night|tonight|afternoon|dinner)\b/i.test(text)) return "pm";
  if (hour === 12) return "pm";
  const otherDay = new RegExp(`\\b(?:tomorrow|tmrw|tmr|next|${WEEKDAY}|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)|\\d{4}-\\d\\d`, "i");
  if (!anyDay && !otherDay.test(text)) {
    const morning = hour * 60 + minute;
    const clockNow = minutesOf(now);
    if (morning > clockNow && (hour >= 7 || morning - clockNow <= 180)) return "am";
    if (morning + 720 > clockNow) return "pm";
  }
  return hour < 8 ? "pm" : "am";
}

/** The next month that has this day of the month, today included. */
function nextDayOfMonth(day: number, now: Date): string | null {
  if (day < 1 || day > 31) return null;
  for (let i = 0; i < 12; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() + i, day);
    if (date.getDate() === day && dayKey(date) >= dayKey(now)) return dayKey(date);
  }
  return null;
}

/** Whether people here write 5 January as 5/1, going by the device's language. */
const dayFirst = () => /^31/.test(new Date(2000, 11, 31).toLocaleDateString());

/**
 * Rewrites phrases the date library gets wrong, such as "at 5" (it says 5 in
 * the morning), and hides words that only look like dates ("sun cream").
 * With `anyDay` the time isn't about today, so what has passed today says nothing.
 */
export function prepare(text: string, now: Date, anyDay = false): string {
  const half = (h: string, m: string | undefined) => guessHalf(Number(h), Number(m ?? 0), text, now, anyDay);
  const isHour = (h: string) => Number(h) >= 1 && Number(h) <= 12;

  return (
    text
      .replace(/\b(?:tom+or+ow|tomorro|tomorrw|tomrow|tmrow|2morrow)s?\b/gi, "tomorrow")
      .replace(/\b(?:wensday|wednesay|wendsday)\b/gi, "wednesday")
      .replace(/\b(?:thrusday|thurday|thursay)\b/gi, "thursday")
      .replace(/\b(?:firday|frday|fridy)\b/gi, "friday")
      .replace(/\b(?:saterday|satuday|staurday)\b/gi, "saturday")
      .replace(/\b(?:the )?day after (?:tomorrow|tmrw|tmr)\b/gi, dayKey(addDays(now, 2)))
      .replace(/\b(?:the )?(?:end of (?:the )?day|eod)\b|\b(?:right )?now$/gi, "today")
      .replace(
        /\b(on|by|until|till|for|to|before)( the)? (\d{1,2})(?:st|nd|rd|th)(?=\s*(?:$|[,.!#]|at\b|by\b|\d))/gi,
        (all, word: string, _the, d: string) => {
          const day = nextDayOfMonth(Number(d), now);
          return day ? `${word} ${day}` : all;
        }
      )
      .replace(/^(?:the )?(\d{1,2})(?:st|nd|rd|th)$/i, (all, d: string) => nextDayOfMonth(Number(d), now) ?? all)
      .replace(/(^|\s)(\d{1,2})\/(\d{1,2})(\/\d{2,4})?(?=\s|$|[,.!])(\s*(?:kg|g|l|ml|cups?|litres?|tsp|tbsp|of)\b)?/gi, (all, lead: string, a: string, b: string, year: string | undefined, amount: string | undefined) => {
        if (amount) return `${lead}${a}${HIDDEN}/${b}${amount}`;
        return dayFirst() && Number(b) <= 12 ? `${lead}${b}/${a}${year ?? ""}` : all;
      })
      // Clock words.
      .replace(/\b(?:at )?half past (\d{1,2})\b/gi, (all, h: string) => (isHour(h) ? `at ${h}:30` : all))
      .replace(/\b(?:at )?quarter past (\d{1,2})\b/gi, (all, h: string) => (isHour(h) ? `at ${h}:15` : all))
      .replace(/\b(?:at )?quarter to (\d{1,2})\b/gi, (all, h: string) => (isHour(h) ? `at ${Number(h) - 1 || 12}:45` : all))
      .replace(/\b(?:at )?(\d{1,2}(?::\d\d)?) ?o'? ?clock\b/gi, "at $1")
      .replace(/\b(\d{1,2}(?::\d\d)?) (?:in the (morning|afternoon|evening)|at (night))\b/gi, (all, time: string, part?: string) =>
        isHour(time.split(":")[0]) ? `${time}${part === "morning" ? "am" : "pm"}` : all
      )
      // Hours without am or pm.
      .replace(/\bfrom (\d{1,2})(:\d\d)? (?:to|till|until|-) (\d{1,2})(:\d\d)?(?!\s*(?:am|pm|a\.m|p\.m|:|\d))\b/gi, (all, a: string, am: string | undefined, b: string, bm: string | undefined) => {
        if (!isHour(a) || !isHour(b)) return all;
        const first = half(a, am?.slice(1));
        const second = Number(b) % 12 <= Number(a) % 12 ? (first === "am" ? "pm" : "am") : first;
        return `from ${a}${am ?? ""}${first} to ${b}${bm ?? ""}${second}`;
      })
      .replace(/(^|[\s(])(at |around |@ ?|by |before |after |till |until )?(\d{1,2})(:[0-5]\d)?(?![\w:./-])/gi, (all, lead: string, word: string | undefined, h: string, m: string | undefined, at: number, whole: string) => {
        const before = whole.slice(0, at);
        const after = whole.slice(at + all.length);
        if (NOT_A_TIME.test(after)) return word ? all.replace(h, HIDDEN + h) : all;
        if (!isHour(h) || HAS_HALF.test(after) || /^\s*(?:to|-|–)\s*\d/.test(after)) return all;
        // "07:30" is a 24-hour clock.
        if (m && h.charAt(0) === "0") return all;
        const strict = /^(?:by|before|after|till|until) $/i.test(word ?? "");
        const ends = new RegExp(`^\\s*(?:$|[,.!?#)]|(?:on|in|with|and|then|${DAY_WORD})\\b)`, "i").test(after);
        const afterDay = new RegExp(`\\b(?:${DAY_WORD}|morning|afternoon|evening|night)$`, "i").test(before.trim());
        const isTime = m || (word ? !strict || ends : afterDay && ends);
        if (!isTime) return all;
        const minute = m?.slice(1);
        return `${lead}${word && /at|around|@/i.test(word) ? "at " : (word ?? "")}${h}${m ?? ""}${half(h, minute)}`;
      })
      // "30 min walk" is a length, "in 30 min" is a time.
      .replace(new RegExp(`\\b(in |after |within )?((?:\\d+(?:\\.\\d+)?|an?|half an?|one|two|three)[ -]?)(${UNIT})\\b(?! (?:from now|later|ago))`, "gi"), (all, inWord: string | undefined, n: string, unit: string) =>
        inWord ? all : `${n}${HIDDEN}${unit}`
      )
      .replace(/(^|\s)(\d{1,2} (?:to|-) \d{1,2})(?!\s*(?:am|pm|:|\d))(?=\s|$)/gi, (all, lead: string, range: string, at: number, whole: string) =>
        /\bfrom$/i.test(whole.slice(0, at)) ? all : `${lead}${range.replace(" ", ` ${HIDDEN}`)}`
      )
      // Everyday words that are also short names of days and months.
      .replace(/(^|\S+\s+)(sun|sat|wed|may|march|mar|now|second)(?=\s+[a-z])/gi, (all, lead: string, word: string, at: number, whole: string) => {
        const next = whole.slice(at + all.length).trim();
        const dated = /^(?:on|by|this|next|last|until|till|every|from|in|and|or|before|after)\s+$/i.test(lead);
        const timed = new RegExp(`^(?:at|by|\\d|${DAY_WORD}|morning|afternoon|evening|night|noon)`, "i").test(next);
        return dated || timed ? all : `${lead}${word.charAt(0)}${HIDDEN}${word.slice(1)}`;
      })
  );
}

/** On 30 December the library reads "30 dec" as next year's. */
function fixToday(day: Date, words: string, now: Date): Date {
  const nextYear = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
  if (dayKey(day) !== dayKey(nextYear) || /\d{4}|year/.test(words)) return day;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), day.getHours(), day.getMinutes());
}

export interface NewTaskText extends QuickAddResult {
  /** ISO end, when a stretch of time was given ("3-4pm"). */
  end: string | null;
  /** How long it takes, when the text says so ("read 30 min"). */
  minutes: number | null;
}

/** parseQuickAdd() with the corrections above. */
export function readNewTask(text: string, projects: QuickAddProject[], now: Date, anyDay = false): NewTaskText {
  const parsed = parseQuickAdd(prepare(text, now, anyDay), projects, now);
  const result: NewTaskText = { ...parsed, title: unhide(parsed.title), end: null, minutes: readLength(text) };
  if (!parsed.dueDate || !parsed.dueText) return result;

  if (parsed.hasTime) {
    const due = fixToday(new Date(parsed.dueDate), parsed.dueText, now);
    result.dueDate = timedDueDate(due.getTime());
    const end = chrono.parse(parsed.dueText, now, { forwardDate: true })[0]?.end?.date();
    if (end && end > due) result.end = end.toISOString();
  } else {
    result.dueDate = dayKey(fixToday(parseLocalDate(parsed.dueDate), parsed.dueText, now));
  }
  return result;
}

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, half: 0.5, "half a": 0.5, "half an": 0.5 };
// A word needs a space and a whole unit after it, or "am" would be "a m".
const AMOUNT = /\b(?:(half an?|an?|one|two|three|four)[ -](minutes?|mins?|hours?|hrs?|days?|weeks?)|(\d+(?:\.\d+)?)[ -]?(minutes?|mins?|m|hours?|hrs?|h|days?|weeks?))\b/i;

export interface Amount {
  n: number;
  unit: "minute" | "day";
}

/** "an hour", "30 min", "2 days" */
export function readAmount(text: string): Amount | null {
  const m = text.match(AMOUNT);
  if (!m) return null;
  const n = m[1] ? NUMBERS[m[1].toLowerCase()] : Number(m[3]);
  const unit = (m[2] ?? m[4]).charAt(0).toLowerCase();
  if (unit === "m") return { n, unit: "minute" };
  if (unit === "h") return { n: n * 60, unit: "minute" };
  return { n: unit === "w" ? n * 7 : n, unit: "day" };
}

/** A length in minutes, but not "in 30 min", which is a moment. */
function readLength(text: string): number | null {
  const at = text.search(AMOUNT);
  if (at === -1 || /\b(in|after|within)\s+$/i.test(text.slice(0, at)) || /^.{0,20}\b(from now|later|ago|before|early)\b/i.test(text.slice(at))) return null;
  const amount = readAmount(text.slice(at));
  return amount && amount.unit === "minute" && amount.n >= 1 && amount.n <= 600 ? Math.round(amount.n) : null;
}

const PARTS: [RegExp, number][] = [
  [/\bmorning\b/i, 9 * 60],
  [/\bafternoon\b/i, 14 * 60],
  [/\bevening\b/i, 18 * 60],
  [/\b(night|tonight)\b/i, 20 * 60],
];

/** Reads a phrase that is only a day or a time: "Friday", "tomorrow at 5", "6". Null if it is anything else, or in the past. */
export function readWhen(phrase: string, now: Date): When | null {
  let text = phrase.trim().replace(/^(?:on|at|to|until|till|by|for)\s+(?=\S)/i, "").replace(/[.!]+$/, "");
  if (/^\d{1,2}(:\d\d)?$/.test(text)) text = `at ${text}`;
  if (/^(?:the )?weekend$/i.test(text)) text = "this weekend";
  text = prepare(text, now);

  const found = chrono.parse(text, now, { forwardDate: true });
  if (found.length !== 1) return null;
  const { start, text: words, index } = found[0];
  const rest = (text.slice(0, index) + " " + text.slice(index + words.length)).replace(/\b(on|at|the|by|in|around|instead|please)\b/gi, "");
  if (/\S/.test(rest) || found[0].end) return null;

  const date = fixToday(start.date(), words, now);
  const part = PARTS.filter(([name]) => name.test(words))[0];
  const timed = start.isCertain("hour");
  const dated = start.isCertain("day") || start.isCertain("weekday") || start.isCertain("month") || Boolean(part);
  if (dayKey(date) < dayKey(now)) return null;
  return {
    day: dated ? dayKey(date) : null,
    minutes: timed ? minutesOf(date) : part ? part[1] : null,
  };
}
