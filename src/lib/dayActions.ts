"use client";

import type { TaskChange } from "@/lib/dayPlan";
import { toggleHabitForDay, setHabitCount } from "@/lib/habitActions";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import { runMutation } from "@/lib/mutate";
import { edit } from "@/lib/offline/changes";
import type { Assignment, Task } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import { syncCalendar, taskKeys, updateTask, type TaskPatch } from "@/lib/taskActions";
import { toast } from "@/lib/toast";

const supabase = createClient();

/** Saves changes to several tasks as one: together on screen, and one error if it fails. */
async function saveChanges(userId: string, changes: { task: Task; patch: TaskPatch }[]): Promise<boolean> {
  const patches: Record<string, TaskPatch> = {};
  // Tasks that change in the same way go in one request.
  const groups: Record<string, { patch: TaskPatch; ids: string[] }> = {};
  const keys: Record<string, true> = {};
  changes.forEach(({ task, patch }) => {
    patches[task.id] = patch;
    const same = JSON.stringify(patch);
    (groups[same] ?? (groups[same] = { patch, ids: [] })).ids.push(task.id);
    taskKeys(userId, task.project_id).forEach((key) => (keys[key] = true));
  });

  const res = await runMutation<Task[], { id: string }[]>({
    key: Object.keys(keys),
    optimistic: (list) => (list ?? []).map((task) => (patches[task.id] ? { ...task, ...patches[task.id] } : task)),
    request: async () => {
      const results = await Promise.all(
        Object.keys(groups).map((same) =>
          supabase.from("tasks").update(groups[same].patch).in("id", groups[same].ids).select("id")
        )
      );
      const failed = results.find((result) => result.error);
      if (failed) return { data: null, error: failed.error };
      return { data: results.reduce<{ id: string }[]>((all, result) => all.concat(result.data ?? []), []), error: null };
    },
    offline: changes.map(({ task, patch }) => edit(userId, "tasks", task.id, patch)),
    errorMsg: "Couldn't move your tasks",
  });
  if (!res.ok) return false;
  if (res.waits) return true;
  changes.forEach(({ task, patch }) => {
    if ("due_date" in patch && (task.due_date || patch.due_date || task.google_calendar_event_id)) {
      syncCalendar({ ...task, ...patch } as Task);
    }
  });
  return true;
}

/** Moves several tasks at once, with a single Undo. */
export async function moveTasks(userId: string, changes: TaskChange[], message: string): Promise<boolean> {
  if (!changes.length) return true;
  if (!(await saveChanges(userId, changes))) return false;
  toast.undo(message, () => {
    void saveChanges(
      userId,
      changes.map(({ task, patch }) => {
        const before: TaskPatch = {};
        if ("due_date" in patch) before.due_date = task.due_date;
        if ("scheduled_for" in patch) before.scheduled_for = task.scheduled_for ?? null;
        return { task: { ...task, ...patch } as Task, patch: before };
      })
    );
  });
  return true;
}

/** Opens a finished task again, with an Undo that keeps the time it was first finished. */
export async function reopenTask(userId: string, task: Task): Promise<void> {
  const open = await updateTask(userId, task, { status: "todo" });
  if (!open) return;
  toast.undo(`${task.title} is open again`, () => {
    void updateTask(userId, open, { status: "done", completed_at: task.completed_at ?? new Date().toISOString() });
  });
}

/** Ticks a habit for `day`, or takes the tick away. One tick counts once towards a weekly or monthly target. */
export async function tickHabit(userId: string, habit: Habit, day: string, log?: HabitLog): Promise<boolean> {
  const before = log?.count ?? 0;
  const daily = habit.frequency === "daily";
  const undone = daily ? before >= habit.target_count : before > 0;
  const saved = daily
    ? await toggleHabitForDay(userId, habit, day, log)
    : await setHabitCount(userId, habit, day, undone ? 0 : 1, log);
  if (!saved) return false;

  const after: HabitLog = {
    ...(log ?? { id: `tmp-${habit.id}-${day}`, habit_id: habit.id, user_id: userId, logged_date: day, notes: null }),
    count: undone ? 0 : daily ? habit.target_count : 1,
  };
  toast.undo(
    `${habit.name} ${undone ? "is open again" : "done"}`,
    () => void setHabitCount(userId, habit, day, before, after),
    "habit"
  );
  return true;
}

function setAssignmentStatus(userId: string, assignment: Assignment, status: string) {
  return runMutation<Assignment[], { id: string }[]>({
    key: `assignments:${userId}`,
    optimistic: (list) => (list ?? []).map((a) => (a.id === assignment.id ? { ...a, status } : a)),
    request: () => supabase.from("assignments").update({ status }).eq("id", assignment.id).select("id"),
    offline: [edit(userId, "assignments", assignment.id, { status })],
    errorMsg: "Couldn't save assignment",
  });
}

export async function finishAssignment(userId: string, assignment: Assignment): Promise<boolean> {
  const res = await setAssignmentStatus(userId, assignment, "done");
  if (res.ok) {
    toast.undo(`${assignment.title} done`, () => void setAssignmentStatus(userId, assignment, assignment.status));
  }
  return res.ok;
}
