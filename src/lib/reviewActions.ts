"use client";

// Going through the tasks the AI wasn't sure about. Every choice has an Undo.
import type { Task } from "@/lib/queries";
import { createTask, deleteTask, updateTask, type NewTask, type TaskPatch } from "@/lib/taskActions";
import { toast } from "@/lib/toast";

/** Open tasks still to be checked, oldest first. Skipped ones wait at the end. */
export function reviewQueue(tasks: Task[], skipped: string[] = []): Task[] {
  const turn = (task: Task) => skipped.indexOf(task.id);
  return tasks
    .filter((task) => task.is_unsure && task.status !== "done")
    .sort((a, b) => turn(a) - turn(b) || (a.created_at ?? "").localeCompare(b.created_at ?? ""));
}

/** The old values of whatever `patch` changes. */
export function patchBack(task: Task, patch: TaskPatch): TaskPatch {
  const back: Record<string, unknown> = {};
  Object.keys(patch).forEach((key) => (back[key] = task[key as keyof Task] ?? null));
  return back as TaskPatch;
}

/** Everything a deleted task needs to be made again. */
export function taskFields(task: Task): NewTask {
  const { title, status, priority, due_date, scheduled_for, snoozed_until, project_id } = task;
  const { content, checklist, estimated_minutes, is_unsure, recurrence_rule, recurrence_parent_id } = task;
  const fields: NewTask = { title, status, priority, due_date, scheduled_for, snoozed_until, project_id };
  Object.assign(fields, { content, checklist, estimated_minutes, is_unsure, recurrence_rule, recurrence_parent_id });
  // Leave empty ones to the database, which has its own defaults.
  Object.keys(fields).forEach((key) => {
    const name = key as keyof NewTask;
    if (fields[name] === null || fields[name] === undefined) delete fields[name];
  });
  return fields;
}

/** Takes the task as it is, or with changes. */
export async function acceptTask(userId: string, task: Task, changes: TaskPatch = {}): Promise<boolean> {
  const patch: TaskPatch = { ...changes, is_unsure: false };
  const saved = await updateTask(userId, task, patch);
  if (!saved) return false;
  toast.undo(
    Object.keys(changes).length ? "Changed and kept" : "Kept",
    () => void updateTask(userId, saved, { ...patchBack(task, patch), is_unsure: true }),
    "task"
  );
  return true;
}

export async function dropTask(userId: string, task: Task): Promise<boolean> {
  if (!(await deleteTask(userId, task))) return false;
  toast.undo("Dropped", () => void createTask(userId, taskFields(task)), "task");
  return true;
}
