// Turns text into a new task, note or event.
import { dayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { nextOccurrence, parseRule } from "@/lib/recurrence";
import type { NewThing, SavePlan, SmartContext } from "./types";
import { addDays, atTime, dueAt, minutesOf, readNewTask } from "./when";

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const plain = { details: "", priority: null, project_id: null, confidence: 1, due_date: null };

/** One line becomes the title. More than that becomes a title and a body. */
export function notePlan(text: string, type: "note" | "idea" = "note"): SavePlan {
  const lines = text.trim().split("\n");
  const first = lines[0].trim();
  // A long first line is the note itself, not a name for it.
  const [title, details] = first.length <= 80 ? [first, lines.slice(1).join("\n").trim()] : ["", text.trim()];
  return { kind: "save", things: [{ ...plain, type, title: capital(title), details }] };
}

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY = "(?:sun|mon|tue|tues|wed|wednes|thu|thur|thurs|fri|sat|satur)(?:day)?s?";
const TIME_NEXT = "(?=\\s*(?:$|[,.!#]|at\\b|by\\b|from\\b|\\d))";

/** "every day", "on mondays and fridays", "monthly on the 5th" */
function readRepeat(text: string, now: Date): { rule: string; rest: string } | null {
  const take = (pattern: RegExp, rule: (m: RegExpMatchArray) => string | null) => {
    const m = text.match(pattern);
    const found = m && rule(m);
    return m && found ? { rule: found, rest: text.replace(m[0], " ").replace(/\s+/g, " ").trim() } : null;
  };
  const listed = (words: string) => {
    const days = DAYS.map((d, i) => (new RegExp(`\\b${d}`, "i").test(words) ? i : -1)).filter((i) => i !== -1);
    return days.length ? `weekly:${days.join(",")}` : null;
  };
  const list = `${DAY}(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*&\\s*)${DAY})*`;
  return (
    take(/\b(?:every ?day|each day)\b/i, () => "daily") ??
    take(new RegExp(`\\bdaily${TIME_NEXT}`, "i"), () => "daily") ??
    take(new RegExp(`\\b(?:(?:every|each|on) weekdays?|weekdays)${TIME_NEXT}`, "i"), () => "weekdays") ??
    take(/\b(?:every|each) weekend\b/i, () => "weekly:0,6") ??
    take(new RegExp(`\\b(?:every|each) (${list})\\b`, "i"), (m) => listed(m[1])) ??
    take(new RegExp(`\\bon ((?:${DAY.replace("s?", "s")})(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*&\\s*)${DAY.replace("s?", "s")})*)\\b`, "i"), (m) => listed(m[1])) ??
    take(/\b(?:every month|each month|monthly)(?: on the (\d{1,2})(?:st|nd|rd|th)?)?\b/i, (m) => `monthly:${m[1] ?? now.getDate()}`) ??
    take(new RegExp(`\\b(?:every week|weekly)${TIME_NEXT}`, "i"), () => `weekly:${now.getDay()}`)
  );
}

/** First time a repeating task is due: today if that still works, else the next day that fits. */
function firstDue(rule: string, dueDate: string | null, hasTime: boolean, now: Date): string {
  const minutes = hasTime && dueDate ? minutesOf(new Date(dueDate)) : null;
  // "starting Monday" gives a day to begin from. A bare time doesn't.
  const start = dueDate && !hasTime ? parseLocalDate(dueDate) : now;
  let day = nextOccurrence(parseRule(rule)!, addDays(start, -1));
  if (minutes !== null && atTime(dayKey(day), minutes) <= now) day = nextOccurrence(parseRule(rule)!, day);
  return minutes === null ? dayKey(day) : dueAt(dayKey(day), minutes);
}

export interface SaveOptions {
  /** "event: …" or "add … to my calendar". */
  asEvent?: boolean;
}

/** A task, or a calendar event when the text gives a stretch of time and a calendar is connected. */
export function taskPlan(text: string, ctx: SmartContext, opts: SaveOptions = {}): SavePlan {
  const { now, projects } = ctx;
  const repeat = readRepeat(text, now);
  const read = readNewTask(repeat?.rest ?? text, projects, now, Boolean(repeat));
  const title = capital(read.title.replace(/^[\s,:;-]+|[\s,:;-]+$/g, "") || text.trim());
  const canEvent = ctx.calendarConnected === true && !repeat && read.dueDate !== null;

  if (canEvent && (opts.asEvent || read.end)) {
    const end = read.end ?? (read.hasTime ? new Date(new Date(read.dueDate!).getTime() + 3_600_000).toISOString() : dayKey(addDays(parseLocalDate(read.dueDate!), 1)));
    return { kind: "save", things: [{ ...plain, type: "event", title, due_date: read.dueDate, end }] };
  }

  const thing: NewThing = {
    ...plain,
    type: "task",
    title,
    due_date: repeat ? firstDue(repeat.rule, read.dueDate, read.hasTime, now) : read.dueDate,
    priority: read.priority,
    project_id: read.project?.id ?? null,
  };
  if (repeat) thing.recurrence_rule = repeat.rule;
  const minutes = read.end && read.dueDate ? Math.round((Date.parse(read.end) - Date.parse(read.dueDate)) / 60_000) : read.minutes;
  if (minutes) thing.estimated_minutes = minutes;

  const plan: SavePlan = { kind: "save", things: [thing] };
  if (read.unknownProject) plan.hint = `no project “${read.unknownProject}”`;
  else if (opts.asEvent) plan.hint = ctx.calendarConnected === false ? "your calendar isn't connected" : "an event needs a day";
  return plan;
}
