// Moving tasks between days, and the lists behind the morning plan and the
// evening wrap-up. Pure: src/lib/dayActions.ts does the saving.

import { dayKey, dueDayKey } from "@/lib/dates";
import type { Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";
import { dueValue, planDay, plannedFor } from "@/lib/taskWhen";
import { daysBetween, priorityRank, type Day, type TaskItem } from "@/lib/timeline";

export type DatePatch = Partial<Pick<Task, "due_date" | "scheduled_for">>;
export interface TaskChange {
  task: Task;
  patch: DatePatch;
}

/** "YYYY-MM-DD" for the day after `now`. */
export const tomorrowKey = (now: Date) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

/**
 * What to change so a task is for `day`, today or later: planDay(), but a time
 * that has already gone by is dropped, or the task would be late again at once.
 */
export function moveToDay(task: Task, day: string, now: Date): DatePatch {
  const patch: DatePatch = planDay(task, day);
  const due = patch.due_date ?? task.due_date;
  if (due && dueDayKey(due) === day && !isAllDayValue(due) && new Date(due) <= now) patch.due_date = day;
  if (plannedFor(task) === day) delete patch.scheduled_for;
  return patch;
}

/** Takes a task off the day without deleting it. A deadline that is still ahead stays. */
export function dropPatch(task: Task, now: Date): DatePatch {
  const patch: DatePatch = {};
  if (task.due_date && dueDayKey(task.due_date) <= dayKey(now)) patch.due_date = null;
  if (task.scheduled_for) patch.scheduled_for = null;
  return patch;
}

/** Leaves out tasks that are already right. */
export function changesFor(tasks: Task[], patchOf: (task: Task) => DatePatch): TaskChange[] {
  return tasks.map((task) => ({ task, patch: patchOf(task) })).filter(({ patch }) => Object.keys(patch).length > 0);
}

// ── "Later" ──────────────────────────────────────────────────────────

const EVENING_HOUR = 20;

export interface LaterChoice {
  label: string;
  /** The moment it comes back, to show next to the label. */
  at?: Date;
  /** Change its dates… */
  patch?: DatePatch;
  /** …or hide it until then. For tasks without a time, whose deadline must not change. */
  until?: string;
}

export function laterChoices(task: Task, now: Date): LaterChoice[] {
  const today = dayKey(now);
  const due = task.due_date;
  const timed = Boolean(due && !isAllDayValue(due) && dueDayKey(due) <= today);
  const at = (label: string, moment: Date): LaterChoice =>
    timed
      ? { label, at: moment, patch: { due_date: dueValue(today, moment.toTimeString().slice(0, 5)) } }
      : { label, at: moment, until: moment.toISOString() };

  const quarter = 15 * 60_000;
  const hour = new Date(Math.ceil((now.getTime() + 60 * 60_000) / quarter) * quarter);
  const evening = new Date(now.getFullYear(), now.getMonth(), now.getDate(), EVENING_HOUR);

  const choices: LaterChoice[] = [];
  if (dayKey(hour) === today) choices.push(at("In an hour", hour));
  if (evening > hour) choices.push(at("This evening", evening));
  choices.push({
    label: timed ? "Tomorrow, same time" : "Tomorrow",
    patch: moveToDay(task, tomorrowKey(now), now),
  });
  if (timed) choices.push({ label: "Any time today", patch: { due_date: today } });
  return choices;
}

// ── Morning plan ─────────────────────────────────────────────────────

export const MAX_PICKS = 3;
/** The day counts as over at this hour when adding up free time. */
export const DAY_ENDS_HOUR = 22;
const MAX_CANDIDATES = 10;
const SOON_DAYS = 3;

export interface Candidate {
  task: Task;
  why: "overdue" | "today" | "soon" | "started" | "important" | "slipped";
}

/** Tasks to choose from in the morning: overdue, then due today, then suggestions. Ones with a time today already have a place. */
export function planCandidates(tasks: Task[], day: Day, now: Date): Candidate[] {
  const today = dayKey(now);
  const inDay: Record<string, true> = {};
  const all: Candidate[] = [];
  const add = (task: Task, why: Candidate["why"]) => {
    if (inDay[task.id]) return;
    inDay[task.id] = true;
    all.push({ task, why });
  };
  const taskOf = (item: TaskItem) => item.task;

  day.upNext.forEach((item) => {
    if (item.source === "task") inDay[item.task.id] = true;
  });
  // Picked before: keep those at the top, so opening the plan again shows them.
  const picked = day.anytime.map(taskOf).filter((task) => plannedFor(task) === today);
  picked.forEach((task) => add(task, "today"));
  day.overdue.map(taskOf).forEach((task) => add(task, "overdue"));
  day.anytime.map(taskOf).forEach((task) =>
    add(task, task.due_date && dueDayKey(task.due_date) === today ? "today" : "slipped")
  );

  const suggestion = (task: Task): Candidate["why"] | null => {
    if (task.status === "done" || inDay[task.id]) return null;
    if (task.snoozed_until && new Date(task.snoozed_until) > now) return null;
    if ((plannedFor(task) ?? "") > today) return null;
    if (task.due_date && daysBetween(today, dueDayKey(task.due_date)) <= SOON_DAYS) return "soon";
    if (task.status === "in_progress") return "started";
    return task.priority === "high" ? "important" : null;
  };
  const order = ["soon", "started", "important"];
  tasks
    .map((task) => ({ task, why: suggestion(task) }))
    .filter((c): c is Candidate => c.why !== null)
    .sort((a, b) => order.indexOf(a.why) - order.indexOf(b.why) || priorityRank(a.task) - priorityRank(b.task))
    .forEach((c) => add(c.task, c.why));

  return all.slice(0, Math.max(MAX_CANDIDATES, picked.length));
}

/** Saves the picks: chosen tasks are planned for today, and ones that were chosen before are let go. */
export function pickChanges(candidates: Candidate[], pickedIds: string[], now: Date): TaskChange[] {
  const today = dayKey(now);
  return changesFor(
    candidates.map((c) => c.task),
    (task) => {
      if (pickedIds.indexOf(task.id) !== -1) return moveToDay(task, today, now);
      return plannedFor(task) === today ? { scheduled_for: null } : {};
    }
  );
}

// ── Evening wrap-up ──────────────────────────────────────────────────

/** What is left at the end of the day: open tasks without a time still to come. */
export function leftovers(day: Day): TaskItem[] {
  return day.anytime.concat(day.overdue);
}

/** Moves everything left to tomorrow, except the tasks to drop. */
export function wrapChanges(left: TaskItem[], droppedIds: string[], now: Date): TaskChange[] {
  const tomorrow = tomorrowKey(now);
  return changesFor(
    left.map((item) => item.task),
    (task) => (droppedIds.indexOf(task.id) !== -1 ? dropPatch(task, now) : moveToDay(task, tomorrow, now))
  );
}

