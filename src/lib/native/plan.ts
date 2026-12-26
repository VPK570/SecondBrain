// Works out what the phone should show: which reminders ring and when, the
// "Now / Next" line, and today's habits. Pure: no phone, no database, no clock.

import { dayKey } from "@/lib/dates";
import { inQuietHours, timeToMinutes } from "@/lib/push/time";
import { isAllDayValue } from "@/lib/recurrence";
import { formatTime, SYNCED_TASK_PREFIX } from "@/lib/schedule";
import type { HabitsInfo, NowInfo, Reminder } from "./types";

// Only the fields used here, so rows from the database can be passed as they are.
export interface PlanTask {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  snoozed_until?: string | null;
  priority?: string | null;
  estimated_minutes?: number | null;
}

export interface PlanEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
}

export interface PlanHabit {
  id: string;
  name: string;
  frequency: string;
  target_count: number;
}

export interface PlanHabitLog {
  habit_id: string;
  logged_date: string;
  count: number;
}

export interface PlanSettings {
  /** Minutes before a task's time. */
  taskLeadMinutes: number;
  /** Minutes before a calendar event starts. */
  eventLeadMinutes: number;
  /** "HH:mm" for the daily reminder of open habits, or null for none. */
  habitTime: string | null;
  /** Tasks with these priorities ring until they are answered. */
  importantPriorities: string[];
  /** How long a task takes when it has no estimate. */
  taskMinutes: number;
  /** Nothing rings between these two times, "HH:mm". */
  quietStart: string | null;
  quietEnd: string | null;
}

export const DEFAULT_PLAN: PlanSettings = {
  taskLeadMinutes: 0,
  eventLeadMinutes: 10,
  habitTime: "20:00",
  importantPriorities: ["high"],
  taskMinutes: 30,
  quietStart: null,
  quietEnd: null,
};

export interface PlanInput {
  now: Date;
  tasks: PlanTask[];
  events?: PlanEvent[];
  habits?: PlanHabit[];
  habitLogs?: PlanHabitLog[];
  settings?: Partial<PlanSettings>;
  /** A focus timer that is running. */
  timer?: { taskId?: string; title: string; startedAt: number } | null;
}

/** The id of the one reminder that stands for several habits. The phone shows no Done button on it. */
export const ALL_HABITS_ID = "habits";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The habit reminder is set this many days ahead, in case the app isn't opened. */
const HABIT_DAYS = 7;

const settingsOf = (input: PlanInput): PlanSettings => ({ ...DEFAULT_PLAN, ...input.settings });

/** The exact moment in a stored value, or null when it only names a day. */
function momentOf(value: string | null | undefined): number | null {
  if (!value || isAllDayValue(value)) return null;
  const at = new Date(value).getTime();
  return Number.isNaN(at) ? null : at;
}

/** When a task should ring. A snooze replaces its time, unless the time is later than the snooze. */
function taskRing(task: PlanTask, now: number, leadMinutes: number): number | null {
  const due = momentOf(task.due_date);
  const ring = due === null ? null : due - leadMinutes * MINUTE;
  if (!task.snoozed_until) return ring;

  const until = new Date(task.snoozed_until);
  const end = until.getTime();
  if (Number.isNaN(end) || (ring !== null && ring >= end)) return ring;
  // Snoozed to a day rather than a time. Ringing at midnight helps nobody.
  const dayOnly = isAllDayValue(task.snoozed_until) || (until.getHours() === 0 && until.getMinutes() === 0);
  if (dayOnly) return end > now ? null : ring;
  return end;
}

/** Daily habits that have not reached their target on `day`. */
function openHabits(input: PlanInput, day: string): PlanHabit[] {
  const done: Record<string, number> = {};
  (input.habitLogs ?? []).forEach((log) => {
    if (log.logged_date === day) done[log.habit_id] = (done[log.habit_id] ?? 0) + log.count;
  });
  return dailyHabits(input).filter((h) => (done[h.id] ?? 0) < Math.max(1, h.target_count));
}

const dailyHabits = (input: PlanInput) => (input.habits ?? []).filter((h) => h.frequency === "daily");

function habitReminders(input: PlanInput, time: string | null): Reminder[] {
  const minutes = timeToMinutes(time);
  if (minutes === null) return [];
  const { now } = input;
  const out: Reminder[] = [];
  for (let i = 0; i < HABIT_DAYS; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, minutes);
    const open = openHabits(input, dayKey(at));
    if (!open.length) continue;
    out.push({
      // A single habit can be ticked off from the notification.
      id: open.length === 1 ? open[0].id : ALL_HABITS_ID,
      kind: "habit",
      title: open.length === 1 ? open[0].name : `${open.length} habits left: ${open.map((h) => h.name).join(", ")}`,
      at: at.getTime(),
    });
  }
  return out;
}

/**
 * Every reminder, earliest first. Items that are still open stay in the list
 * for a day after their time (see syncReminders).
 */
export function planReminders(input: PlanInput): Reminder[] {
  const s = settingsOf(input);
  const now = input.now.getTime();
  const out: Reminder[] = [];

  input.tasks.forEach((task) => {
    if (task.status === "done") return;
    const at = taskRing(task, now, s.taskLeadMinutes);
    if (at === null) return;
    const important = s.importantPriorities.indexOf(task.priority ?? "") >= 0;
    out.push({ id: task.id, kind: "task", title: task.title, at, ...(important ? { important } : {}) });
  });

  (input.events ?? []).forEach((event) => {
    const start = momentOf(event.start);
    const end = momentOf(event.end) ?? start;
    if (event.allDay || start === null || end === null || event.title.startsWith(SYNCED_TASK_PREFIX)) return;
    if (Math.max(start, end) <= now) return;
    out.push({
      id: event.id,
      kind: "event",
      title: `${event.title}, ${formatTime(event.start)}`,
      at: start - s.eventLeadMinutes * MINUTE,
    });
  });

  return out
    .concat(habitReminders(input, s.habitTime))
    .filter((r) => {
      const at = new Date(r.at);
      return r.at > now - DAY && !inQuietHours(at.getHours() * 60 + at.getMinutes(), s.quietStart, s.quietEnd);
    })
    .sort((a, b) => a.at - b.at || a.title.localeCompare(b.title));
}

interface Block {
  taskId?: string;
  title: string;
  start: number;
  end: number;
}

/** Today's timed tasks and events that are not over yet, by start time. */
function blocksOf(input: PlanInput): Block[] {
  const s = settingsOf(input);
  const now = input.now.getTime();
  const midnight = new Date(input.now.getFullYear(), input.now.getMonth(), input.now.getDate() + 1).getTime();
  const blocks: Block[] = [];

  input.tasks.forEach((task) => {
    if (task.status === "done" || task.id === input.timer?.taskId) return;
    if (task.snoozed_until && new Date(task.snoozed_until).getTime() > now) return;
    const start = momentOf(task.due_date);
    if (start === null) return;
    const minutes = task.estimated_minutes && task.estimated_minutes > 0 ? task.estimated_minutes : s.taskMinutes;
    blocks.push({ taskId: task.id, title: task.title, start, end: start + minutes * MINUTE });
  });
  (input.events ?? []).forEach((event) => {
    const start = momentOf(event.start);
    if (event.allDay || start === null || event.title.startsWith(SYNCED_TASK_PREFIX)) return;
    blocks.push({ title: event.title, start, end: Math.max(momentOf(event.end) ?? start, start) });
  });

  return blocks
    .filter((b) => b.end > now && b.start < midnight)
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * The "Now / Next" line for the rest of today. The first entry is what is on
 * now, or else what comes next, and the others follow as the day goes on.
 */
export function planLine(input: PlanInput): NowInfo[] {
  const now = input.now.getTime();
  const blocks = blocksOf(input);
  const running = blocks.filter((b) => b.start <= now);
  const upcoming = blocks.filter((b) => b.start > now);
  // When things overlap, the one that started last is what you are doing.
  const line = running.slice(-1).concat(upcoming);
  const label = (b: Block | undefined) => (b ? { next: `${b.title}, ${formatTime(new Date(b.start).toISOString())}` } : {});

  const out: NowInfo[] = line.map((b, i) => {
    const after = line[i + 1];
    return {
      ...(b.taskId ? { taskId: b.taskId } : {}),
      title: b.title,
      ...label(after),
      startsAt: b.start,
      // The line can show one thing, so it moves on when the next one starts.
      endsAt: after ? Math.min(b.end, Math.max(after.start, b.start)) : b.end,
    };
  });

  const { timer } = input;
  if (!timer) return out;
  const first: NowInfo = { title: timer.title, ...label(upcoming[0]), startsAt: timer.startedAt, timer: true };
  if (timer.taskId) first.taskId = timer.taskId;
  return [first].concat(out);
}

/** What the line shows at this moment, or null when nothing is left today. */
export function planNow(input: PlanInput): NowInfo | null {
  return planLine(input)[0] ?? null;
}

/** Today's daily habits, for the widget. */
export function planHabits(input: PlanInput): HabitsInfo {
  const left = openHabits(input, dayKey(input.now));
  const total = dailyHabits(input).length;
  return { done: total - left.length, total, names: left.map((h) => h.name) };
}
