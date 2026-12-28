"use client";

import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import { add, checkInId, edit, remove } from "@/lib/offline/changes";
import { newClientId } from "@/lib/offline/queue";

const supabase = createClient();

const work: Record<string, Promise<unknown>> = {};

/** Quick taps on one habit and day reach the database in the order they were made. */
function inOrder<T>(name: string, request: () => PromiseLike<T>): Promise<T> {
  const mine = (work[name] ?? Promise.resolve()).then(request, request);
  work[name] = mine;
  return mine;
}

/**
 * Set a habit's count for one day. 0 deletes the log; anything else upserts.
 * Optimistically updates the `habitLogs:<user>` cache and rolls back on failure.
 */
export async function setHabitCount(
  userId: string,
  habit: Pick<Habit, "id">,
  date: string,
  count: number,
  existing?: HabitLog
) {
  const key = `habitLogs:${userId}`;
  if (count <= 0) {
    if (!existing) return true;
    const res = await runMutation<HabitLog[]>({
      key,
      // By habit and day: right after a tap, `existing` still has a made-up id.
      optimistic: (list) => (list ?? []).filter((l) => !(l.habit_id === habit.id && l.logged_date === date)),
      request: () =>
        inOrder(`${habit.id}:${date}`, () =>
          supabase.from("habit_logs").delete().eq("habit_id", habit.id).eq("logged_date", date).select("id")
        ),
      offline: [remove(userId, "habit_logs", checkInId(habit.id, date))],
      errorMsg: "Couldn't update habit",
    });
    return res.ok;
  }

  const res = await runMutation<HabitLog[]>({
    key,
    optimistic: (list) => {
      const rest = (list ?? []).filter((l) => !(l.habit_id === habit.id && l.logged_date === date));
      return [
        ...rest,
        existing
          ? { ...existing, count }
          : { id: `tmp-${habit.id}-${date}`, habit_id: habit.id, user_id: userId, logged_date: date, count, notes: null },
      ];
    },
    request: () =>
      inOrder(`${habit.id}:${date}`, () =>
        supabase
          .from("habit_logs")
          .upsert({ habit_id: habit.id, user_id: userId, logged_date: date, count }, { onConflict: "habit_id,logged_date" })
          .select("id")
      ),
    offline: [add(userId, "habit_logs", checkInId(habit.id, date), { habit_id: habit.id, logged_date: date, count })],
    errorMsg: "Couldn't update habit",
  });
  return res.ok;
}

/** Tap behaviour: complete fully, or clear if already complete. */
export function toggleHabitForDay(userId: string, habit: Habit, date: string, existing?: HabitLog) {
  const complete = (existing?.count ?? 0) >= habit.target_count;
  return setHabitCount(userId, habit, date, complete ? 0 : habit.target_count, existing);
}

export type HabitFields = Pick<Habit, "name" | "frequency" | "target_count">;

export async function createHabit(userId: string, fields: HabitFields): Promise<boolean> {
  const id = newClientId();
  const res = await runMutation({
    request: () => supabase.from("habits").insert({ id, ...fields, user_id: userId }).select("id"),
    offline: [add(userId, "habits", id, fields)],
    revalidateKeys: [`habits:${userId}`],
    errorMsg: "Couldn't add habit",
  });
  return res.ok;
}

/** Changes a habit, or puts it away and brings it back with `archived_at`. */
export async function updateHabit(
  userId: string,
  habit: Pick<Habit, "id">,
  patch: Partial<HabitFields & Pick<Habit, "archived_at">>
): Promise<boolean> {
  const res = await runMutation<Habit[]>({
    key: `habits:${userId}`,
    optimistic: (list) => (list ?? []).map((row) => (row.id === habit.id ? { ...row, ...patch } : row)),
    request: () => supabase.from("habits").update(patch).eq("id", habit.id).select("id"),
    offline: [edit(userId, "habits", habit.id, patch)],
    errorMsg: "Couldn't save habit",
  });
  return res.ok;
}

/** Deletes a habit with all of its check-ins. */
export async function deleteHabit(userId: string, habit: Pick<Habit, "id">): Promise<boolean> {
  const res = await runMutation<Habit[]>({
    key: `habits:${userId}`,
    optimistic: (list) => (list ?? []).filter((row) => row.id !== habit.id),
    request: () => supabase.from("habits").delete().eq("id", habit.id).select("id"),
    offline: [remove(userId, "habits", habit.id)],
    revalidateKeys: [`habitLogs:${userId}`],
    errorMsg: "Couldn't delete habit",
  });
  return res.ok;
}
