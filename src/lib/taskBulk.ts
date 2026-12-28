"use client";

// Changing several tasks at once, with one message and one Undo for all of them.

import { runMutation, type DbResult } from "@/lib/mutate";
import { edit, remove } from "@/lib/offline/changes";
import type { Task } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import {
  deleteTask,
  needsCalendarSync,
  normalizePatch,
  removeCalendarEvent,
  spawnNextOccurrence,
  syncCalendar,
  taskKeys,
  type TaskPatch,
} from "@/lib/taskActions";
import { toast } from "@/lib/toast";

const supabase = createClient();

interface Change {
  task: Task;
  patch: TaskPatch;
}

type Ids = { id: string }[];

/** Ids travel in the address of the request, which can't be endless. */
const PER_REQUEST = 100;

export const countText = (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`;

const unique = (list: string[]) => list.filter((item, i) => list.indexOf(item) === i);

/** Every list the tasks are in, and the ones they move to. */
const keysOf = (userId: string, projects: (string | null | undefined)[]) =>
  unique(projects.reduce<string[]>((keys, id) => keys.concat(taskKeys(userId, id)), taskKeys(userId)));

/** Runs one request per 100 ids. An id that comes back missing was not changed, and that counts as an error. */
async function inParts(ids: string[], request: (part: string[]) => PromiseLike<DbResult<Ids>>): Promise<DbResult<Ids>> {
  let rows: Ids = [];
  for (let from = 0; from < ids.length; from += PER_REQUEST) {
    const { data, error } = await request(ids.slice(from, from + PER_REQUEST));
    if (error) return { data: null, error };
    rows = rows.concat(data ?? []);
  }
  if (rows.length && rows.length < ids.length) {
    return { data: null, error: { message: `${ids.length - rows.length} of ${ids.length} were not changed. Try those again.` } };
  }
  return { data: rows, error: null };
}

/** Writes the changes, on screen first. Null when it didn't work. `waits`: kept on the device until there is a connection. */
async function saveMany(userId: string, changes: Change[]): Promise<{ tasks: Task[]; waits: boolean } | null> {
  const byId: Record<string, TaskPatch> = {};
  const groups: Record<string, string[]> = {};
  changes.forEach(({ task, patch }) => {
    byId[task.id] = patch;
    const same = JSON.stringify(patch);
    groups[same] = (groups[same] ?? []).concat(task.id);
  });

  const res = await runMutation<Task[], Ids>({
    key: keysOf(userId, changes.map(({ task }) => task.project_id)),
    optimistic: (list) => (list ?? []).map((task) => (byId[task.id] ? ({ ...task, ...byId[task.id] } as Task) : task)),
    request: async () => {
      let rows: Ids = [];
      for (const same of Object.keys(groups)) {
        const patch = JSON.parse(same) as TaskPatch;
        const { data, error } = await inParts(groups[same], (ids) =>
          supabase.from("tasks").update(patch).in("id", ids).select("id")
        );
        // No rows and no error: the database refused quietly, and runMutation says so.
        if (error || !data?.length) return { data: null, error };
        rows = rows.concat(data);
      }
      return { data: rows, error: null };
    },
    offline: changes.map(({ task, patch }) => edit(userId, "tasks", task.id, patch)),
    revalidateKeys: keysOf(userId, changes.map(({ patch }) => patch.project_id)),
    errorMsg: `Couldn't change ${countText(changes.length)}`,
  });
  if (!res.ok) return null;
  const waits = Boolean(res.waits);
  const tasks = changes.map(({ task, patch }) => {
    const saved = { ...task, ...patch } as Task;
    if (!waits && needsCalendarSync(task, patch)) syncCalendar(saved);
    return saved;
  });
  return { tasks, waits };
}

/** Finishes the ones that are still open. */
export async function finishTasks(userId: string, tasks: Task[]): Promise<boolean> {
  const open = tasks.filter((task) => task.status !== "done");
  if (!open.length) return true;
  const now = new Date().toISOString();
  const saved = await saveMany(
    userId,
    open.map((task) => ({ task, patch: { status: "done", completed_at: now } }))
  );
  if (!saved) return false;
  const done = saved.tasks;

  const nextOnes = (async () => {
    const made: Task[] = [];
    if (saved.waits) return made;
    for (const task of done) {
      const next = await spawnNextOccurrence(userId, task);
      if (next) made.push(next);
    }
    return made;
  })();
  toast.undo(`${countText(open.length)} done`, async () => {
    const reopened = await saveMany(
      userId,
      done.map((task, i) => ({ task, patch: normalizePatch(task, { status: open[i].status }) }))
    );
    const made = await nextOnes;
    if (reopened) for (const task of made) await deleteTask(userId, task);
  });
  await nextOnes;
  return true;
}

/** Changes the day, the deadline or the project of each task. `change` returns what to write for one. */
export async function moveTasks(
  userId: string,
  tasks: Task[],
  change: (task: Task) => Pick<TaskPatch, "scheduled_for" | "due_date" | "project_id">,
  message: string
): Promise<boolean> {
  const changes = tasks.map((task) => ({ task, patch: change(task) }));
  const moved = await saveMany(userId, changes);
  if (!moved) return false;
  toast.undo(message, () => {
    void saveMany(
      userId,
      changes.map(({ task, patch }, i) => {
        const before: TaskPatch = {};
        if ("scheduled_for" in patch) before.scheduled_for = task.scheduled_for ?? null;
        if ("due_date" in patch) before.due_date = task.due_date;
        if ("project_id" in patch) before.project_id = task.project_id;
        return { task: moved.tasks[i], patch: before };
      })
    );
  });
  return true;
}

export async function deleteTasks(userId: string, tasks: Task[]): Promise<boolean> {
  const ids = tasks.map((task) => task.id);
  const res = await runMutation<Task[], Ids>({
    key: keysOf(userId, tasks.map((task) => task.project_id)),
    optimistic: (list) => (list ?? []).filter((task) => ids.indexOf(task.id) === -1),
    request: () => inParts(ids, (part) => supabase.from("tasks").delete().in("id", part).select("id")),
    offline: ids.map((id) => remove(userId, "tasks", id)),
    successMsg: `${countText(tasks.length)} deleted`,
    errorMsg: `Couldn't delete ${countText(tasks.length)}`,
  });
  if (res.ok && !res.waits) tasks.forEach(removeCalendarEvent);
  return res.ok;
}
