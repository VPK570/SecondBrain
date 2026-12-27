// Works out what today looks like: what is on now, what comes next, and where
// every task, event, habit and study deadline goes. Pure: no React, no database.

import { dayKey, daysAgo, dueDayKey } from "@/lib/dates";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Assessment, Assignment, Subject, Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";
import { eventOnDay, SYNCED_TASK_PREFIX, type CalendarEvent } from "@/lib/schedule";
import { plannedFor } from "@/lib/taskWhen";

const MINUTE = 60_000;

/** How long a task takes when it has no estimate. The phone's Now line uses the same. */
export const TASK_MINUTES = 30;
/** Study deadlines show up this many days ahead. */
const DEADLINE_DAYS = 3;

interface Base {
  /** Unique on the page. */
  key: string;
  title: string;
  /** Milliseconds, or null when it has no time of its own. */
  start: number | null;
  end: number | null;
  done: boolean;
}

export type TaskItem = Base & { source: "task"; task: Task };
export type EventItem = Base & { source: "event"; event: CalendarEvent };
export type HabitItem = Base & {
  source: "habit";
  habit: Habit;
  /** Today's check-in. */
  log?: HabitLog;
  /** Days in a row, for daily habits. */
  streak: number;
  /** Check-ins today, this week or this month, whichever its target is for. */
  count: number;
};
/** An assignment, or an exam or test. `days` is how far away it is: 0 today, below 0 late. */
export type DeadlineItem = Base & {
  source: "deadline";
  day: string;
  days: number;
  subject: string | null;
  assignment?: Assignment;
};

export type AgendaItem = TaskItem | EventItem | HabitItem | DeadlineItem;

// ── Now and next ─────────────────────────────────────────────────────

type Timed = Pick<Base, "start" | "end" | "done">;

/**
 * What is on at `now` and what comes after it. Things without a time and
 * finished things don't count. When things overlap, the one that started last is
 * what you are doing.
 */
export function nowNext<T extends Timed>(items: T[], now: number): { now: T | null; next: T | null } {
  const open = items.filter((item) => !item.done && item.start !== null).sort(byStart);
  const on = open.filter((item) => item.start! <= now && now < (item.end ?? item.start!));
  return { now: on[on.length - 1] ?? null, next: open.find((item) => item.start! > now) ?? null };
}

function byStart(a: Timed, b: Timed) {
  return (a.start ?? Infinity) - (b.start ?? Infinity) || (a.end ?? 0) - (b.end ?? 0);
}

/** How much of an item is left at `now`, from 1 to 0. */
export function fractionLeft(item: Pick<Base, "start" | "end">, now: number): number {
  if (item.start === null || item.end === null || item.end <= item.start) return 1;
  return Math.min(1, Math.max(0, (item.end - now) / (item.end - item.start)));
}

// ── Tasks ────────────────────────────────────────────────────────────

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
export const priorityRank = (task: Pick<Task, "priority">) => RANK[task.priority ?? ""] ?? 3;

export const taskMinutes = (task: Pick<Task, "estimated_minutes">) =>
  task.estimated_minutes && task.estimated_minutes > 0 ? task.estimated_minutes : TASK_MINUTES;

type Place = "timed" | "anytime" | "overdue";

/** Where an open task goes today, or null when it is for another day. */
export function placeTask(task: Task, now: Date): { place: Place; start: number | null; end: number | null } | null {
  const today = dayKey(now);
  const due = task.due_date ? dueDayKey(task.due_date) : null;
  const planned = plannedFor(task);
  const length = taskMinutes(task) * MINUTE;

  const back = task.snoozed_until ? new Date(task.snoozed_until) : null;
  if (back && back > now && dayKey(back) > today) return null;
  const snoozedToday = back !== null && dayKey(back) === today;

  let start = due === today && !isAllDayValue(task.due_date!) ? new Date(task.due_date!).getTime() : null;
  // A snooze until later today is its new time. Without a time of its own it is free again afterwards.
  if (snoozedToday && back.getTime() > (start ?? 0) && (start !== null || back.getTime() + length > now.getTime())) {
    start = back.getTime();
  }
  if (start !== null) {
    const end = start + length;
    return { place: end > now.getTime() ? "timed" : "overdue", start, end };
  }

  const untimed = (place: Place) => ({ place, start: null, end: null });
  if (due === today || planned === today || snoozedToday) return untimed("anytime");
  if (due !== null && due < today) return untimed("overdue");
  // Planned for an earlier day. With the deadline still ahead it isn't late.
  if (planned !== null && planned < today) return untimed(due === null ? "overdue" : "anytime");
  return null;
}

function byChoice(today: string) {
  const score = (task: Task) => (plannedFor(task) === today ? 0 : 1);
  return (a: TaskItem, b: TaskItem) =>
    score(a.task) - score(b.task) || priorityRank(a.task) - priorityRank(b.task) || a.title.localeCompare(b.title);
}

/** The day an overdue task was meant for. */
export function lateSince(task: Pick<Task, "due_date" | "scheduled_for">): string {
  return (task.due_date ? dueDayKey(task.due_date) : plannedFor(task)) ?? "";
}

// ── Habits ───────────────────────────────────────────────────────────

const target = (habit: Pick<Habit, "target_count">) => Math.max(1, habit.target_count);

/** The first day of the habit's week (from Monday) or month. Daily habits start over every day. */
function periodStart(habit: Pick<Habit, "frequency">, now: Date): string {
  if (habit.frequency === "weekly") return daysAgo((now.getDay() + 6) % 7, now);
  if (habit.frequency === "monthly") return daysAgo(now.getDate() - 1, now);
  return dayKey(now);
}

/** Days in a row up to today. Today counts once it is done, and doesn't break the streak before that. */
export function habitStreak(habit: Pick<Habit, "id" | "target_count">, logs: HabitLog[], now: Date): number {
  const kept: Record<string, true> = {};
  logs.forEach((log) => {
    if (log.habit_id === habit.id && log.count >= target(habit)) kept[log.logged_date] = true;
  });
  let streak = kept[dayKey(now)] ? 1 : 0;
  for (let back = 1; kept[daysAgo(back, now)]; back++) streak++;
  return streak;
}

function habitItems(habits: Habit[], logs: HabitLog[], now: Date): HabitItem[] {
  const today = dayKey(now);
  const items = habits.map((habit): HabitItem => {
    const own = logs.filter((log) => log.habit_id === habit.id);
    const log = own.find((entry) => entry.logged_date === today);
    const since = periodStart(habit, now);
    const count = own.reduce(
      (sum, entry) => (entry.logged_date >= since && entry.logged_date <= today ? sum + entry.count : sum),
      0
    );
    return {
      source: "habit",
      key: `habit:${habit.id}`,
      title: habit.name,
      start: null,
      end: null,
      // A weekly habit you did today is done for today, even with more to go this week.
      done: count >= target(habit) || (habit.frequency !== "daily" && Boolean(log?.count)),
      habit,
      log,
      streak: habit.frequency === "daily" ? habitStreak(habit, own, now) : 0,
      count,
    };
  });
  // Finished for the week on an earlier day: nothing to show today.
  return items.filter((item) => !item.done || Boolean(item.log?.count));
}

// ── Study deadlines ──────────────────────────────────────────────────

/** Whole days from one "YYYY-MM-DD" to another. */
export function daysBetween(from: string, to: string): number {
  const utc = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** Open assignments, and exams and tests that aren't over, up to `within` days ahead. */
export function deadlineItems(input: Omit<DayInput, "tasks">, today: string, within = DEADLINE_DAYS): DeadlineItem[] {
  const subjects = input.subjects ?? [];
  const nameOf = (id: string) => subjects.find((subject) => subject.id === id)?.name ?? null;
  const item = (key: string, title: string, day: string, subject: string | null, assignment?: Assignment): DeadlineItem => ({
    source: "deadline",
    key,
    title,
    start: null,
    end: null,
    done: false,
    day: day.slice(0, 10),
    days: daysBetween(today, day.slice(0, 10)),
    subject,
    assignment,
  });

  const tests = input.assessments ?? [];
  const assignments = (input.assignments ?? [])
    .filter((a) => a.status !== "done")
    .map((a) => item(`assignment:${a.id}`, a.title, a.due_date, nameOf(a.subject_id), a));
  const exams = tests
    .map((t) => item(`assessment:${t.id}`, t.title, t.date, nameOf(t.subject_id)))
    .concat(
      subjects
        // The same exam is often entered as a test too.
        .filter((s) => s.exam_date && !tests.some((t) => t.subject_id === s.id && t.date.slice(0, 10) === s.exam_date))
        .map((s) => item(`exam:${s.id}`, `${s.name} exam`, s.exam_date!, null))
    )
    .filter((exam) => exam.days >= 0);

  return assignments
    .concat(exams)
    .filter((deadline) => deadline.days <= within)
    .sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
}

// ── The day ──────────────────────────────────────────────────────────

export interface DayInput {
  now: Date;
  tasks: Task[];
  events?: CalendarEvent[];
  habits?: Habit[];
  logs?: HabitLog[];
  assignments?: Assignment[];
  assessments?: Assessment[];
  subjects?: Subject[];
}

export interface Day {
  now: AgendaItem | null;
  next: AgendaItem | null;
  /** Things with a time that are on or still to come, then deadlines, all-day events and habits. */
  upNext: AgendaItem[];
  /** Tasks for today without a time. The ones picked for today come first. */
  anytime: TaskItem[];
  /** Tasks from earlier days, oldest first, and tasks whose time went by today. */
  overdue: TaskItem[];
  /** Finished or over. */
  earlier: AgendaItem[];
}

export function buildDay(input: DayInput): Day {
  const { now } = input;
  const today = dayKey(now);
  const at = now.getTime();

  const timed: AgendaItem[] = [];
  const anytime: TaskItem[] = [];
  const overdue: TaskItem[] = [];
  const earlier: (AgendaItem & { endedAt: number })[] = [];

  input.tasks.forEach((task) => {
    const base = { source: "task" as const, key: `task:${task.id}`, title: task.title, task };
    if (task.status === "done") {
      if (!task.completed_at || dayKey(new Date(task.completed_at)) !== today) return;
      const endedAt = new Date(task.completed_at).getTime();
      earlier.push({ ...base, start: null, end: null, done: true, endedAt });
      return;
    }
    const placed = placeTask(task, now);
    if (!placed) return;
    const item: TaskItem = { ...base, start: placed.start, end: placed.end, done: false };
    ({ timed, anytime, overdue })[placed.place].push(item);
  });

  const allDay: EventItem[] = [];
  (input.events ?? []).forEach((event) => {
    if (event.title.startsWith(SYNCED_TASK_PREFIX) || !eventOnDay(event, today)) return;
    const base = { source: "event" as const, key: `event:${event.calendarId}:${event.id}`, title: event.title, event };
    if (event.allDay) {
      allDay.push({ ...base, start: null, end: null, done: false });
      return;
    }
    const start = new Date(event.start).getTime();
    const end = Math.max(new Date(event.end).getTime(), start);
    if (end <= at) earlier.push({ ...base, start, end, done: true, endedAt: end });
    else timed.push({ ...base, start, end, done: false });
  });

  const habits = habitItems(input.habits ?? [], input.logs ?? [], now);
  // Check-ins carry no time of day, so finished habits go after everything else.
  habits.filter((habit) => habit.done).forEach((habit) => earlier.push({ ...habit, endedAt: Infinity }));

  const deadlines = deadlineItems(input, today);
  const soon = deadlines.filter((deadline) => deadline.days <= 0);
  const ahead = deadlines.filter((deadline) => deadline.days > 0);

  const lateDay = (item: TaskItem) => (item.start !== null ? today : lateSince(item.task));
  return {
    ...nowNext(timed, at),
    upNext: timed
      .sort(byStart)
      .concat(soon, allDay, habits.filter((habit) => !habit.done), ahead),
    anytime: anytime.sort(byChoice(today)),
    overdue: overdue.sort((a, b) => lateDay(a).localeCompare(lateDay(b)) || byStart(a, b) || a.title.localeCompare(b.title)),
    earlier: earlier.sort((a, b) => (a.endedAt === b.endedAt ? 0 : a.endedAt - b.endedAt)),
  };
}

/** How many things are still to do today. Events happen by themselves, and later deadlines can wait. */
export function leftToday(day: Day): number {
  const open = day.upNext.filter(
    (item) => item.source === "task" || item.source === "habit" || (item.source === "deadline" && item.assignment && item.days <= 0)
  );
  return open.length + day.anytime.length + day.overdue.length;
}

/** What the card at the top of Today is about. */
export type HeroView =
  /** The timer is running. `item` is null when its task is done, deleted or for another day. */
  | { mode: "focus"; item: TaskItem | null; title: string; since: number }
  | { mode: "now"; item: AgendaItem }
  /** Nothing until `next`. */
  | { mode: "free"; minutes: number }
  /** No more times today, so the best open task. */
  | { mode: "pick"; item: TaskItem }
  /** Only habits and assignments are left. */
  | { mode: "left"; count: number }
  | { mode: "done" }
  | { mode: "clear" };

export function heroView(day: Day, timer: { task_id: string | null; title: string; started_at: string } | null, now: Date): HeroView {
  if (timer) {
    const tasks = day.upNext.concat(day.anytime, day.overdue).filter((item): item is TaskItem => item.source === "task");
    const item = tasks.find((candidate) => candidate.task.id === timer.task_id) ?? null;
    return { mode: "focus", item, title: item?.title ?? timer.title, since: new Date(timer.started_at).getTime() };
  }
  if (day.now) return { mode: "now", item: day.now };
  if (day.next) return { mode: "free", minutes: Math.ceil((day.next.start! - now.getTime()) / MINUTE) };
  const pick = day.anytime[0] ?? day.overdue[0];
  if (pick) return { mode: "pick", item: pick };
  const count = leftToday(day);
  if (count) return { mode: "left", count };
  return { mode: day.earlier.length ? "done" : "clear" };
}

/** The day without the thing the card at the top already shows. */
export function withoutItem(day: Day, key: string | undefined): Day {
  if (!key) return day;
  const others = <T extends AgendaItem>(items: T[]) => items.filter((item) => item.key !== key);
  return { ...day, upNext: others(day.upNext), anytime: others(day.anytime), overdue: others(day.overdue) };
}

/** Open tasks that fit in a gap: the ones for today in their usual order, then the overdue ones. */
export function whatFits(day: Day, minutes: number): TaskItem[] {
  return day.anytime.concat(day.overdue).filter((item) => taskMinutes(item.task) <= minutes);
}

/** Minutes without anything planned between two moments. Overlapping plans count once. */
export function freeMinutes(items: Pick<Base, "start" | "end">[], from: number, until: number): number {
  let free = 0;
  let at = from;
  items
    .filter((item) => item.start !== null && item.end !== null)
    .sort((a, b) => a.start! - b.start!)
    .forEach((item) => {
      const start = Math.min(item.start!, until);
      if (start > at) free += start - at;
      at = Math.max(at, item.end!);
    });
  if (until > at) free += until - at;
  return Math.round(free / MINUTE);
}

/** "45 min", "2 h", "1 h 5 min". */
export function durationText(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  if (whole < 60) return `${whole} min`;
  return `${Math.floor(whole / 60)} h${whole % 60 ? ` ${whole % 60} min` : ""}`;
}
