// Sorts the Tasks page into groups and writes the small text in each row.

import { dayKey } from "@/lib/dates";
import { getProjectName } from "@/lib/getProjectName";
import type { Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";
import { clock, dayInText, dayName, deadlineDay, plannedFor } from "@/lib/taskWhen";

export type GroupBy = "date" | "project";
export type Show = "open" | "doing" | "done" | "all";
export type Priority = "high" | "medium" | "low";

export interface TaskFilter {
  show: Show;
  /** null for any. */
  priority: Priority | null;
}

export interface TaskGroup {
  id: string;
  title: string;
  late?: boolean;
  projectId?: string;
  tasks: Task[];
}

export const isDone = (task: Pick<Task, "status">) => task.status === "done";
const priorityOf = (task: Pick<Task, "priority">) => task.priority ?? "low";

export function matches(task: Task, { show, priority }: TaskFilter): boolean {
  if (priority && priorityOf(task) !== priority) return false;
  if (show === "all") return true;
  if (show === "doing") return task.status === "in_progress";
  return isDone(task) === (show === "done");
}

/**
 * The day an open task is listed under: the day it is planned for or its
 * deadline, whichever comes first. A plan that slipped moves to today while the
 * deadline is still ahead.
 */
export function listDay(task: Pick<Task, "due_date" | "scheduled_for">, today: string): string | null {
  const due = deadlineDay(task);
  const planned = plannedFor(task);
  if (!due || !planned) return due ?? planned;
  if (due < today) return due;
  const first = planned < due ? planned : due;
  return first < today ? today : first;
}

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** By day, then by time with untimed ones last, then the important ones first. */
function byDay(today: string) {
  const time = (task: Task) =>
    task.due_date && !isAllDayValue(task.due_date) ? new Date(task.due_date).getTime() : Infinity;
  const place = (task: Task) => ({ task, day: listDay(task, today) ?? "9999", time: time(task) });
  return (tasks: Task[]) =>
    tasks
      .map(place)
      .sort(
        (a, b) =>
          (a.day === b.day ? 0 : a.day < b.day ? -1 : 1) ||
          (a.time === b.time ? 0 : a.time - b.time) ||
          RANK[priorityOf(a.task)] - RANK[priorityOf(b.task)] ||
          a.task.title.localeCompare(b.task.title)
      )
      .map((entry) => entry.task);
}

const latestFirst = (tasks: Task[]) =>
  tasks.slice().sort((a, b) => {
    const [x, y] = [a.completed_at ?? "", b.completed_at ?? ""];
    return x === y ? 0 : x < y ? 1 : -1;
  });

const shift = (now: Date, days: number) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));

function openByDate(tasks: Task[], now: Date): TaskGroup[] {
  const [today, tomorrow, week] = [shift(now, 0), shift(now, 1), shift(now, 7)];
  const groups: TaskGroup[] = [
    { id: "overdue", title: "Overdue", late: true, tasks: [] },
    { id: "today", title: "Today", tasks: [] },
    { id: "tomorrow", title: "Tomorrow", tasks: [] },
    { id: "week", title: "Next 7 days", tasks: [] },
    { id: "later", title: "Later", tasks: [] },
    { id: "none", title: "No date", tasks: [] },
  ];
  byDay(today)(tasks).forEach((task) => {
    const day = listDay(task, today);
    const i = !day ? 5 : day < today ? 0 : day === today ? 1 : day === tomorrow ? 2 : day <= week ? 3 : 4;
    groups[i].tasks.push(task);
  });
  return groups;
}

function doneByDate(tasks: Task[], now: Date): TaskGroup[] {
  const [today, yesterday, week] = [shift(now, 0), shift(now, -1), shift(now, -7)];
  const groups: TaskGroup[] = [
    { id: "done-today", title: "Finished today", tasks: [] },
    { id: "done-yesterday", title: "Finished yesterday", tasks: [] },
    { id: "done-week", title: "Last 7 days", tasks: [] },
    { id: "done-earlier", title: "Earlier", tasks: [] },
  ];
  latestFirst(tasks).forEach((task) => {
    const day = task.completed_at ? dayKey(new Date(task.completed_at)) : "";
    groups[day >= today ? 0 : day === yesterday ? 1 : day >= week ? 2 : 3].tasks.push(task);
  });
  return groups;
}

function byProject(open: Task[], done: Task[], now: Date): TaskGroup[] {
  const groups: Record<string, TaskGroup> = {};
  byDay(shift(now, 0))(open)
    .concat(latestFirst(done))
    .forEach((task) => {
      const id = task.project_id ?? "";
      const group = (groups[id] = groups[id] ?? {
        id: `project-${id || "none"}`,
        title: id ? (getProjectName(task, null) ?? "Project") : "No project",
        projectId: id || undefined,
        tasks: [],
      });
      group.tasks.push(task);
    });
  return Object.keys(groups)
    .map((id) => groups[id])
    .sort((a, b) => Number(!a.projectId) - Number(!b.projectId) || a.title.localeCompare(b.title));
}

/** The groups to show, without the empty ones. */
export function groupTasks(tasks: Task[], by: GroupBy, filter: TaskFilter, now = new Date()): TaskGroup[] {
  const shown = tasks.filter((task) => matches(task, filter));
  const open = shown.filter((task) => !isDone(task));
  const done = shown.filter(isDone);
  const groups = by === "project" ? byProject(open, done, now) : openByDate(open, now).concat(doneByDate(done, now));
  return groups.filter((group) => group.tasks.length > 0);
}

/** The first `limit` rows of the groups, so a very long list can be drawn in portions. */
export function firstRows(groups: TaskGroup[], limit: number): TaskGroup[] {
  const out: TaskGroup[] = [];
  let left = limit;
  for (let i = 0; i < groups.length && left > 0; i++) {
    out.push(groups[i].tasks.length > left ? { ...groups[i], tasks: groups[i].tasks.slice(0, left) } : groups[i]);
    left -= groups[i].tasks.length;
  }
  return out;
}

/** The grey line and the text on the right of a row. */
export function rowText(task: Task, by: GroupBy | "board", now = new Date()): { sub: string; at: string } {
  const project = by === "date" ? getProjectName(task, null) : null;
  if (isDone(task)) {
    const at = task.completed_at ? new Date(task.completed_at) : null;
    const day = at && dayName(dayKey(at), now);
    const recent = day === "Today" || day === "Yesterday";
    return {
      sub: [by === "date" && recent ? null : day, project].filter(Boolean).join(", "),
      at: at && recent ? clock(at) : "",
    };
  }

  const today = dayKey(now);
  const day = listDay(task, today);
  const due = deadlineDay(task);
  const timed = Boolean(task.due_date) && !isAllDayValue(task.due_date!) && due === day;
  const steps = task.checklist ?? [];
  const back = task.snoozed_until ? new Date(task.snoozed_until) : null;
  // The title above the row already says it.
  const headed = by === "date" && day !== null && day >= today && day <= shift(now, 1);
  const parts = [
    day && !headed ? dayName(day, now) : null,
    due && due !== day ? `due ${dayInText(due, now)}` : null,
    project,
    task.status === "in_progress" && by !== "board" ? "doing" : null,
    task.priority === "high" ? "high priority" : null,
    steps.length ? `${steps.filter((step) => step.done).length} of ${steps.length} steps` : null,
    task.recurrence_rule ? "repeats" : null,
    back && back > now ? `snoozed until ${dayInText(dayKey(back), now)}, ${clock(back)}` : null,
  ].filter(Boolean) as string[];
  const sub = parts.join(", ");
  return {
    // A project keeps its own capitals.
    sub: parts[0] === project ? sub : sub.charAt(0).toUpperCase() + sub.slice(1),
    at: timed ? clock(new Date(task.due_date!)) : due === today ? "Due today" : "",
  };
}
