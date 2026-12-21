"use client";

import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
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

function needsCalendarSync(task: Task, patch: TaskPatch) {
  const touched = "due_date" in patch || "status" in patch || "title" in patch;
  return touched && (Boolean(task.due_date) || Boolean(patch.due_date) || Boolean(task.google_calendar_event_id));
}

/** Fire-and-forget: keep Google Calendar in step. 400 = not connected, ignored. */
export function syncCalendar(task: Task) {
  fetch("/api/google-calendar/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      taskId: task.id,
      title: task.title,
      dueDate: task.due_date,
      status: task.status,
      eventId: task.google_calendar_event_id,
    }),
  })
    .then((res) => {
      if (res.status === 409) toast.error("Google Calendar access was removed. Reconnect it in Settings.");
    })
    .catch(() => {});
}

function patchList(list: Task[] | undefined, id: string, patch: TaskPatch) {
  return (list ?? []).map((t) => (t.id === id ? { ...t, ...patch } : t));
}

export async function updateTask(userId: string, task: Task, rawPatch: TaskPatch, listKey?: string) {
  const patch = normalizePatch(task, rawPatch);
  const key = listKey ?? `tasks:${userId}`;
  const res = await runMutation<Task[]>({
    key,
    optimistic: (list) => patchList(list, task.id, patch),
    request: () => supabase.from("tasks").update(patch).eq("id", task.id).select("id"),
    revalidateKeys: taskKeys(userId, task.project_id).filter((k) => k !== key),
    errorMsg: "Couldn't update task",
  });
  if (res.ok && needsCalendarSync(task, patch)) syncCalendar({ ...task, ...patch } as Task);
  if (res.ok && patch.status === "done" && task.status !== "done" && task.recurrence_rule) {
    await spawnNextOccurrence(userId, { ...task, ...patch } as Task);
  }
  return res.ok ? ({ ...task, ...patch } as Task) : null;
}

/**
 * Completing a recurring task creates the next instance. Instances share a
 * root (recurrence_parent_id); an existing open instance for the same date is
 * reused so un-completing and re-completing doesn't create duplicates.
 */
export async function spawnNextOccurrence(userId: string, task: Task) {
  if (!task.recurrence_rule) return null;
  const due = nextDueDate(task.recurrence_rule, task.due_date);
  if (!due) return null;
  const rootId = task.recurrence_parent_id ?? task.id;

  const { data: existing } = await supabase
    .from("tasks")
    .select("id, due_date")
    .eq("recurrence_parent_id", rootId)
    .neq("status", "done")
    .neq("id", task.id);
  if ((existing ?? []).some((t) => (t.due_date ?? "").slice(0, 10) === due.slice(0, 10))) return null;

  const created = await createTask(userId, {
    title: task.title,
    priority: task.priority ?? undefined,
    project_id: task.project_id,
    content: task.content,
    checklist: task.checklist?.map((item) => ({ ...item, done: false })) ?? null,
    estimated_minutes: task.estimated_minutes,
    recurrence_rule: task.recurrence_rule,
    recurrence_parent_id: rootId,
    due_date: due,
  });
  if (created) toast.info(`Next one scheduled for ${due.slice(0, 10)}`);
  return created;
}

export async function deleteTask(userId: string, task: Task, listKey?: string) {
  const key = listKey ?? `tasks:${userId}`;
  const res = await runMutation<Task[]>({
    key,
    optimistic: (list) => (list ?? []).filter((t) => t.id !== task.id),
    request: () => supabase.from("tasks").delete().eq("id", task.id).select("id"),
    revalidateKeys: taskKeys(userId, task.project_id).filter((k) => k !== key),
    errorMsg: "Couldn't delete task",
  });
  if (res.ok && task.google_calendar_event_id) {
    syncCalendar({ ...task, status: "done" });
  }
  return res.ok;
}

export async function createTask(userId: string, fields: NewTask, opts: { successMsg?: string } = {}) {
  const row = { status: "todo", ...normalizePatch({ status: "todo" }, fields), user_id: userId };
  const res = await runMutation<Task[], Task>({
    request: () => supabase.from("tasks").insert(row).select("*").single(),
    revalidateKeys: taskKeys(userId, fields.project_id),
    successMsg: opts.successMsg,
    errorMsg: "Couldn't create task",
  });
  if (!res.ok) return null;
  const created = res.data as Task;
  if (created?.due_date) syncCalendar(created);
  return created;
}
