"use client";

import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import type { Habit, HabitLog } from "@/lib/habitQueries";

const supabase = createClient();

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
      optimistic: (list) => (list ?? []).filter((l) => l.id !== existing.id),
      // By habit and day: right after a tap, `existing` still has a made-up id.
      request: () => supabase.from("habit_logs").delete().eq("habit_id", habit.id).eq("logged_date", date).select("id"),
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
      supabase
        .from("habit_logs")
        .upsert({ habit_id: habit.id, user_id: userId, logged_date: date, count }, { onConflict: "habit_id,logged_date" })
        .select("id"),
    errorMsg: "Couldn't update habit",
  });
  return res.ok;
}

/** Tap behaviour: complete fully, or clear if already complete. */
export function toggleHabitForDay(userId: string, habit: Habit, date: string, existing?: HabitLog) {
  const complete = (existing?.count ?? 0) >= habit.target_count;
  return setHabitCount(userId, habit, date, complete ? 0 : habit.target_count, existing);
}
