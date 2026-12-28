"use client";

import { apiFetch } from "@/lib/api";
import { dueDay, dueDayKey } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { add, edit, remove } from "@/lib/offline/changes";
import { keepChanges } from "@/lib/offline/outbox";
import { isNetworkError, newClientId } from "@/lib/offline/queue";
import type { Task } from "@/lib/queries";
import { nextDueDate } from "@/lib/recurrence";
import { toast } from "@/lib/toast";

const supabase = createClient();

export type TaskPatch = Partial<
  Pick<
    Task,
    | "title"
    | "status"
    | "priority"
    | "due_date"
    | "scheduled_for"
    | "completed_at"
    | "snoozed_until"
    | "project_id"
    | "content"
    | "checklist"
    | "estimated_minutes"
    | "is_unsure"
    | "recurrence_rule"
    | "recurrence_parent_id"
  >
>;

export type NewTask = TaskPatch & { title: string };

/** SWR keys holding task lists for a user (and optionally one project). */
export function taskKeys(userId: string, projectId?: string | null) {
  const keys = [`tasks:${userId}`];
  if (projectId) keys.push(`projectTasks:${userId}:${projectId}`);
  return keys;
}

/** Fill derived fields: completing a task stamps completed_at, reopening clears it. */
export function normalizePatch(task: Pick<Task, "status">, patch: TaskPatch): TaskPatch {
  if (patch.status === undefined || patch.status === task.status) return patch;
  if ("completed_at" in patch) return patch;
  return { ...patch, completed_at: patch.status === "done" ? new Date().toISOString() : null };
}

/** Whether a change to a task also changes its Google Calendar event. */
export function needsCalendarSync(task: Pick<Task, "due_date" | "google_calendar_event_id">, patch: TaskPatch) {
  const touched = ["due_date", "status", "title", "estimated_minutes"].some((field) => field in patch);
  return touched && (Boolean(task.due_date) || Boolean(patch.due_date) || Boolean(task.google_calendar_event_id));
}

/**
 * Calendar updates for one task run one after the other, so finishing and
 * quickly undoing can't overtake each other. Each one passes on the id of the
 * Google event it left behind (null: none), because the task in hand was
 * usually loaded before that event existed.
 */
const calendarWork: Record<string, Promise<string | null | undefined>> = {};

/** Fire-and-forget: keep Google Calendar in step. 400 = not connected, ignored. */
export function syncCalendar(task: Task) {
  const previous = calendarWork[task.id] ?? Promise.resolve(undefined);
  calendarWork[task.id] = previous.then(async (known) => {
    try {
      const res = await apiFetch("/api/google-calendar/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: task.id,
          title: task.title,
          dueDate: task.due_date,
          status: task.status,
          minutes: task.estimated_minutes ?? null,
          eventId: known === undefined ? task.google_calendar_event_id : known,
        }),
      });
      if (res.status === 409) toast.error("Google Calendar access was removed. Reconnect it in Settings.");
      if (!res.ok) return known;
      return ((await res.json()) as { eventId?: string | null }).eventId ?? null;
    } catch {
      return known;
    }
  });
}

/** Takes a deleted task's event out of Google Calendar. */
export function removeCalendarEvent(task: Task) {
  if (task.google_calendar_event_id || task.id in calendarWork) syncCalendar({ ...task, status: "done" });
}

function patchList(list: Task[] | undefined, id: string, patch: TaskPatch) {
  return (list ?? []).map((t) => (t.id === id ? { ...t, ...patch } : t));
}

interface Saved {
  task: Task;
  /** Kept on the device. The calendar and the next repeat follow when it is sent (sendChanges.ts). */
  waits: boolean;
}

/** Writes a change to one task, on screen first. Null if it wasn't saved. */
async function saveTask(userId: string, task: Task, rawPatch: TaskPatch): Promise<Saved | null> {
  const patch = normalizePatch(task, rawPatch);
  const res = await runMutation<Task[]>({
    key: taskKeys(userId, task.project_id),
    optimistic: (list) => patchList(list, task.id, patch),
    request: () => supabase.from("tasks").update(patch).eq("id", task.id).select("id"),
    offline: [edit(userId, "tasks", task.id, patch)],
    // Moved to another project: that list needs the task too.
    revalidateKeys: patch.project_id ? taskKeys(userId, patch.project_id).slice(1) : [],
    errorMsg: "Couldn't update task",
  });
  if (!res.ok) return null;
  const saved = { ...task, ...patch } as Task;
  if (!res.waits && needsCalendarSync(task, patch)) syncCalendar(saved);
  return { task: saved, waits: Boolean(res.waits) };
}

export async function updateTask(userId: string, task: Task, patch: TaskPatch) {
  const saved = await saveTask(userId, task, patch);
  if (!saved) return null;
  if (!saved.waits && saved.task.status === "done" && task.status !== "done") {
    const next = await spawnNextOccurrence(userId, saved.task);
    if (next?.due_date) toast.info(`Next one: ${dayText(dueDay(next.due_date))}`);
  }
  return saved.task;
}

/** Marks a task done, with an Undo toast. Undo also removes the next repeat it created. */
export async function finishTask(userId: string, task: Task): Promise<Task | null> {
  if (task.status === "done") return task;
  const saved = await saveTask(userId, task, { status: "done" });
  if (!saved) return null;
  const done = saved.task;

  // The toast doesn't wait for the next repeat to be made, but Undo does.
  const next = saved.waits ? Promise.resolve(null) : spawnNextOccurrence(userId, done);
  const nextDue = task.recurrence_rule ? nextDueDate(task.recurrence_rule, task.due_date) : null;
  toast.undo(nextDue ? `Done. Next one: ${dayText(dueDay(nextDue))}` : "Done", async () => {
    const reopened = await saveTask(userId, done, { status: task.status, completed_at: task.completed_at ?? null });
    const created = await next;
    if (reopened && created) await deleteTask(userId, created);
  });
  await next;
  return done;
}

/** Hides a task until `untilISO`, with an Undo toast. */
export async function snoozeTask(userId: string, task: Task, untilISO: string): Promise<Task | null> {
  const snoozed = await saveTask(userId, task, { snoozed_until: untilISO });
  if (!snoozed) return null;
  toast.undo(`Snoozed until ${momentText(new Date(untilISO))}`, () => {
    void saveTask(userId, snoozed.task, { snoozed_until: task.snoozed_until ?? null });
  });
  return snoozed.task;
}

/** Changes when a task is due or planned, with an Undo toast showing `message`. */
export async function moveTask(
  userId: string,
  task: Task,
  patch: Pick<TaskPatch, "due_date" | "scheduled_for">,
  message: string
): Promise<Task | null> {
  const moved = await saveTask(userId, task, patch);
  if (!moved) return null;
  const before: TaskPatch = {};
  if ("due_date" in patch) before.due_date = task.due_date;
  if ("scheduled_for" in patch) before.scheduled_for = task.scheduled_for ?? null;
  toast.undo(message, () => {
    void saveTask(userId, moved.task, before);
  });
  return moved.task;
}

/** "tomorrow" or "Mon, Jan 5". */
function dayText(day: Date, now = new Date()) {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (day.toDateString() === tomorrow.toDateString()) return "tomorrow";
  return day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** "5:30 PM" today, otherwise the day and the time. */
function momentText(at: Date, now = new Date()) {
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return at.toDateString() === now.toDateString() ? time : `${dayText(at, now)}, ${time}`;
}

/**
 * Completing a recurring task creates the next instance. Instances share a
 * root (recurrence_parent_id); an existing open instance for the same date is
 * reused so un-completing and re-completing doesn't create duplicates.
 * Returns the new task, or null when none was made.
 */
export async function spawnNextOccurrence(userId: string, task: Task): Promise<Task | null> {
  if (!task.recurrence_rule) return null;
  const due = nextDueDate(task.recurrence_rule, task.due_date);
  if (!due) return null;
  const rootId = task.recurrence_parent_id ?? task.id;

  const { data: existing, error } = await supabase
    .from("tasks")
    .select("id, due_date")
    .eq("recurrence_parent_id", rootId)
    .neq("status", "done")
    .neq("id", task.id);
  if (error && isNetworkError(error.message)) {
    // The connection went away in between. Finishing it once more, later, makes the next one then.
    await keepChanges([edit(userId, "tasks", task.id, { status: "done", completed_at: task.completed_at })]);
    return null;
  }
  if ((existing ?? []).some((t) => t.due_date && dueDayKey(t.due_date) === dueDayKey(due))) return null;

  return createTask(userId, {
    title: task.title,
    priority: task.priority ?? undefined,
    project_id: task.project_id,
    content: task.content,
    checklist: task.checklist?.map((item) => ({ ...item, done: false })) ?? [],
    estimated_minutes: task.estimated_minutes,
    recurrence_rule: task.recurrence_rule,
    recurrence_parent_id: rootId,
    due_date: due,
  });
}

export async function deleteTask(userId: string, task: Task) {
  const res = await runMutation<Task[]>({
    key: taskKeys(userId, task.project_id),
    optimistic: (list) => (list ?? []).filter((t) => t.id !== task.id),
    request: () => supabase.from("tasks").delete().eq("id", task.id).select("id"),
    offline: [remove(userId, "tasks", task.id)],
    errorMsg: "Couldn't delete task",
  });
  if (res.ok && !res.waits) removeCalendarEvent(task);
  return res.ok;
}

export async function createTask(userId: string, fields: NewTask, opts: { successMsg?: string } = {}) {
  const row = { status: "todo", ...normalizePatch({ status: "todo" }, fields) };
  // Made here, so sending it twice can't make two tasks.
  const id = newClientId();
  const res = await runMutation<Task[], Task>({
    request: () => supabase.from("tasks").insert({ id, ...row, user_id: userId }).select("*").single(),
    offline: [add(userId, "tasks", id, row)],
    revalidateKeys: taskKeys(userId, fields.project_id),
    successMsg: opts.successMsg,
    errorMsg: "Couldn't create task",
  });
  if (!res.ok) return null;
  if (res.waits) return { due_date: null, project_id: null, ...row, id } as Task;
  const created = res.data as Task;
  if (created?.due_date) syncCalendar(created);
  return created;
}
