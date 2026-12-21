// Pure: turns raw rows into the facts a daily brief talks about.
// Shared by the brief API route and the push "tick" (no browser APIs here).
import { isAllDayValue } from "@/lib/recurrence";
import { eventOnDay, type CalendarEvent } from "@/lib/schedule";

export interface BriefTaskRow {
  id: string;
  title: string;
  status: string;
  priority: string | null;
  due_date: string | null;
  scheduled_for?: string | null;
  snoozed_until?: string | null;
}

export interface BriefHabitRow {
  id: string;
  name: string;
  frequency: string;
  target_count: number;
}

export interface BriefLogRow {
  habit_id: string;
  logged_date: string;
  count: number;
}

export interface BriefFactTask {
  id: string;
  title: string;
  priority: string | null;
  /** Local "HH:mm" for timed tasks, else null. */
  time: string | null;
  /** Local "YYYY-MM-DD" due day. */
  day: string;
}

export interface BriefFactEvent {
  title: string;
  /** Local "HH:mm", or null for all-day. */
  time: string | null;
}

export interface BriefFacts {
  day: string;
  overdue: BriefFactTask[];
  dueToday: BriefFactTask[];
  habitsLeft: string[];
  events: BriefFactEvent[];
  inboxCount: number;
}

export interface CollectInput {
  tasks: BriefTaskRow[];
  habits: BriefHabitRow[];
  logs: BriefLogRow[];
  events: CalendarEvent[];
  inboxCount: number;
}

/** UTC instant → local wall clock, with offset in Date#getTimezoneOffset() minutes. */
function toLocal(iso: string, tzOffsetMinutes: number) {
  const local = new Date(new Date(iso).getTime() - tzOffsetMinutes * 60_000).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}

function taskDue(t: BriefTaskRow, tzOffsetMinutes: number): { day: string; time: string | null } | null {
  const v = t.due_date ?? t.scheduled_for ?? null;
  if (!v) return null;
  if (isAllDayValue(v)) return { day: v.slice(0, 10), time: null };
  return toLocal(v, tzOffsetMinutes);
}

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
const rank = (t: BriefFactTask) => PRIORITY_RANK[t.priority ?? ""] ?? 3;

function byUrgency(a: BriefFactTask, b: BriefFactTask) {
  return (
    rank(a) - rank(b) ||
    a.day.localeCompare(b.day) ||
    (a.time ?? "99:99").localeCompare(b.time ?? "99:99") ||
    a.title.localeCompare(b.title)
  );
}

/**
 * @param day local "YYYY-MM-DD" the brief is for
 * @param now current instant, to skip snoozed tasks
 * @param tzOffsetMinutes the user's Date#getTimezoneOffset() (UTC minus local)
 */
export function collectBrief(input: CollectInput, day: string, now: Date, tzOffsetMinutes: number): BriefFacts {
  const overdue: BriefFactTask[] = [];
  const dueToday: BriefFactTask[] = [];
  for (const t of input.tasks) {
    if (t.status === "done") continue;
    if (t.snoozed_until && new Date(t.snoozed_until).getTime() > now.getTime()) continue;
    const due = taskDue(t, tzOffsetMinutes);
    if (!due) continue;
    const fact: BriefFactTask = { id: t.id, title: t.title, priority: t.priority, time: due.time, day: due.day };
    if (due.day < day) overdue.push(fact);
    else if (due.day === day) dueToday.push(fact);
  }
  overdue.sort(byUrgency);
  dueToday.sort(byUrgency);

  const doneCount: Record<string, number> = {};
  for (const l of input.logs) {
    if (l.logged_date === day) doneCount[l.habit_id] = (doneCount[l.habit_id] ?? 0) + l.count;
  }
  const habitsLeft = input.habits
    .filter((h) => h.frequency === "daily" && (doneCount[h.id] ?? 0) < Math.max(1, h.target_count))
    .map((h) => h.name);

  const events = input.events
    .filter((e) => eventOnDay(e, day, tzOffsetMinutes))
    .map((e) => ({ title: e.title, time: e.allDay ? null : toLocal(e.start, tzOffsetMinutes).time }))
    // An event that started yesterday sorts by its start time; good enough for a summary.
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));

  return { day, overdue, dueToday, habitsLeft, events, inboxCount: input.inboxCount };
}

export interface Brief {
  lines: string[];
  top3: string[];
}

/** Top priorities without AI: overdue first, then today, each by priority. */
export function pickTop3(facts: BriefFacts): string[] {
  return facts.overdue.concat(facts.dueToday).slice(0, 3).map((t) => t.title);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Plain brief used when AI is off, over quota or failing. */
export function fallbackBrief(facts: BriefFacts): Brief {
  const lines: string[] = [];
  if (facts.overdue.length) lines.push(`${plural(facts.overdue.length, "overdue task")}, starting with "${facts.overdue[0].title}".`);
  if (facts.dueToday.length) lines.push(`${plural(facts.dueToday.length, "task")} due today.`);
  const firstTimed = facts.events.find((e) => e.time);
  if (facts.events.length) {
    lines.push(
      firstTimed
        ? `${plural(facts.events.length, "event")} on your calendar; first up "${firstTimed.title}" at ${firstTimed.time}.`
        : `${plural(facts.events.length, "event")} on your calendar today.`
    );
  }
  if (facts.habitsLeft.length) lines.push(`Habits left: ${facts.habitsLeft.slice(0, 4).join(", ")}.`);
  if (facts.inboxCount) lines.push(`${plural(facts.inboxCount, "item")} waiting in your inbox.`);
  if (!lines.length) lines.push("Nothing due and nothing scheduled. A clear day.");
  return { lines: lines.slice(0, 5), top3: pickTop3(facts) };
}

/** Never trust the model: keep 1–5 short lines and only real task titles for top 3. */
export function normalizeBrief(raw: unknown, facts: BriefFacts): Brief | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as { lines?: unknown; top3?: unknown };
  const lines = (Array.isArray(r.lines) ? r.lines : [])
    .filter((l): l is string => typeof l === "string" && l.trim().length > 0)
    .map((l) => l.trim().slice(0, 200))
    .slice(0, 5);
  if (!lines.length) return null;
  const titles = facts.overdue.concat(facts.dueToday).map((t) => t.title);
  const top3 = (Array.isArray(r.top3) ? r.top3 : [])
    .filter((t): t is string => typeof t === "string" && titles.indexOf(t) !== -1)
    .filter((t, i, all) => all.indexOf(t) === i)
    .slice(0, 3);
  return { lines, top3: top3.length ? top3 : pickTop3(facts) };
}
