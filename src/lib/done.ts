// What got finished and where the time went, for the Done page. Pure.

import { dayKey } from "@/lib/dates";
import { focusMinutes, type FocusSession } from "@/lib/focus";
import { getProjectName } from "@/lib/getProjectName";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Project, StudySession, Subject, Task } from "@/lib/queries";

export type Range = "today" | "week" | "month";

/** Every day of the range as "YYYY-MM-DD". Weeks start on Monday, and days still to come are included. */
export function rangeDays(range: Range, now: Date): string[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  if (range === "today") return [dayKey(now)];
  const first = range === "week" ? new Date(y, m, d - ((now.getDay() + 6) % 7)) : new Date(y, m, 1);
  const length = range === "week" ? 7 : new Date(y, m + 1, 0).getDate();
  return Array.from({ length }, (_, i) =>
    dayKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() + i))
  );
}

export interface DoneEntry {
  key: string;
  type: "task" | "habit" | "focus" | "study";
  title: string;
  day: string;
  /** For focus and study time. */
  minutes?: number;
  /** Set for tasks, so they can be opened again. */
  task?: Task;
}

export interface DoneInput {
  now: Date;
  tasks: Task[];
  habits: Habit[];
  logs: HabitLog[];
  focus: FocusSession[];
  study: StudySession[];
  subjects: Subject[];
}

const ORDER = { task: 0, habit: 1, focus: 2, study: 3 };

/** Everything finished on the given days, newest day first. Tasks from before completion times were kept have no day and are left out. */
export function doneEntries(input: DoneInput, days: string[]): DoneEntry[] {
  const { now, tasks, habits, logs, focus, study, subjects } = input;
  const wanted: Record<string, true> = {};
  days.forEach((day) => (wanted[day] = true));
  const out: DoneEntry[] = [];

  tasks.forEach((task) => {
    if (task.status !== "done" || !task.completed_at) return;
    const day = dayKey(new Date(task.completed_at));
    if (wanted[day]) out.push({ key: `task:${task.id}`, type: "task", title: task.title, day, task });
  });

  logs.forEach((log) => {
    const habit = habits.find((h) => h.id === log.habit_id);
    if (!habit || !wanted[log.logged_date] || !habitKept(habit, log)) return;
    out.push({ key: `habit:${log.id}`, type: "habit", title: habit.name, day: log.logged_date });
  });

  // Several timers for one task on one day are one line.
  const focused: Record<string, DoneEntry> = {};
  focus.forEach((session) => {
    const day = dayKey(new Date(session.started_at));
    if (!wanted[day]) return;
    const key = `focus:${day}:${session.task_id ?? session.title}`;
    const entry = focused[key] ?? (focused[key] = { key, type: "focus", title: session.title, day, minutes: 0 });
    entry.minutes! += focusMinutes(session, now);
  });
  // Under a minute is Start pressed by accident.
  Object.keys(focused).forEach((key) => focused[key].minutes! >= 1 && out.push(focused[key]));

  study.forEach((session) => {
    const day = session.date.slice(0, 10);
    if (!wanted[day]) return;
    const title = subjects.find((s) => s.id === session.subject_id)?.name ?? "Study";
    out.push({ key: `study:${session.id}`, type: "study", title, day, minutes: session.duration_minutes });
  });

  return out.sort(
    (a, b) =>
      b.day.localeCompare(a.day) ||
      ORDER[a.type] - ORDER[b.type] ||
      (b.task?.completed_at ?? "").localeCompare(a.task?.completed_at ?? "") ||
      (b.minutes ?? 0) - (a.minutes ?? 0)
  );
}

/** One check-in is enough for a day of a weekly or monthly habit. */
function habitKept(habit: Habit, log: HabitLog): boolean {
  return log.count >= (habit.frequency === "daily" ? Math.max(1, habit.target_count) : 1);
}

export interface DoneDay {
  day: string;
  entries: DoneEntry[];
  /** Focus and study time together. */
  minutes: number;
}

/** Entries by day, in the order they come. */
export function byDay(entries: DoneEntry[]): DoneDay[] {
  const out: DoneDay[] = [];
  entries.forEach((entry) => {
    let last = out[out.length - 1];
    if (last?.day !== entry.day) out.push((last = { day: entry.day, entries: [], minutes: 0 }));
    last.entries.push(entry);
    last.minutes += entry.minutes ?? 0;
  });
  return out;
}

export const countOf = (entries: DoneEntry[], type: DoneEntry["type"]) =>
  entries.filter((entry) => entry.type === type).length;

export const minutesOf = (entries: DoneEntry[], type: "focus" | "study") =>
  entries.reduce((sum, entry) => (entry.type === type ? sum + (entry.minutes ?? 0) : sum), 0);

const NO_PROJECT = "No project";

/** Focus time per project over the given days, most first. */
export function projectTime(
  sessions: FocusSession[],
  tasks: Task[],
  projects: Project[],
  days: string[],
  now: Date
): { name: string; minutes: number }[] {
  const nameOf: Record<string, string> = {};
  tasks.forEach((task) => {
    const project = projects.find((p) => p.id === task.project_id);
    nameOf[task.id] = project?.title ?? getProjectName(task, NO_PROJECT)!;
  });
  const totals: Record<string, number> = {};
  sessions.forEach((session) => {
    if (days.indexOf(dayKey(new Date(session.started_at))) === -1) return;
    const name = (session.task_id && nameOf[session.task_id]) || NO_PROJECT;
    totals[name] = (totals[name] ?? 0) + focusMinutes(session, now);
  });
  return Object.keys(totals)
    .map((name) => ({ name, minutes: totals[name] }))
    .filter((row) => row.minutes >= 1)
    .sort((a, b) => b.minutes - a.minutes);
}

export interface Level {
  level: number;
  /** Progress inside this level, and what it takes to finish it. */
  have: number;
  need: number;
}

/** The level for a total. Each level takes `step` more than the one before: 5, 10, 15, … for a step of 5. */
export function levelFor(total: number, step: number): Level {
  let have = Math.max(0, Math.floor(total));
  let level = 1;
  while (have >= level * step) {
    have -= level * step;
    level++;
  }
  return { level, have, need: level * step };
}

/** How much each creature needs for its second level. */
export const LEVEL_STEPS = { task: 5, habit: 5, event: 3, note: 3 };

/** Everything ever finished that is loaded, for the levels. Time is in whole hours. */
export function crewTotals(input: Omit<DoneInput, "subjects">) {
  const { tasks, habits, logs, focus, study, now } = input;
  const minutes =
    focus.reduce((sum, session) => sum + focusMinutes(session, now), 0) +
    study.reduce((sum, session) => sum + session.duration_minutes, 0);
  return {
    tasks: tasks.filter((task) => task.status === "done").length,
    habits: logs.filter((log) => {
      const habit = habits.find((h) => h.id === log.habit_id);
      return habit !== undefined && habitKept(habit, log);
    }).length,
    hours: Math.floor(minutes / 60),
  };
}
