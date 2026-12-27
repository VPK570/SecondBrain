"use client";

import { useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { daysAgo } from "@/lib/dates";
import { HISTORY_DAYS } from "@/lib/queries";
import { loadPages, type LoadResult } from "@/lib/rows";
import { useTable } from "@/lib/useTable";

const supabase = createClient();

export interface Habit {
  id: string;
  name: string;
  icon: string;
  frequency: "daily" | "weekly" | "monthly";
  target_count: number;
  created_at: string;
  /** When it was put away. Missing until 020_habit_archive.sql has been run. */
  archived_at?: string | null;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  user_id: string;
  logged_date: string;
  count: number;
  notes: string | null;
}

const HABIT_SELECT = "id, name, icon, frequency, target_count, created_at";
const MISSING_COLUMN = "42703";

/** Every habit. Also works before 020_habit_archive.sql has been run: then none is put away. */
export async function loadHabits(userId: string): Promise<LoadResult<Habit>> {
  const load = (columns: string) =>
    loadPages<Habit>(
      (from, to) =>
        supabase
          .from("habits")
          .select(columns)
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to) as unknown as PromiseLike<LoadResult<Habit>>
    );
  const all = await load(`${HABIT_SELECT}, archived_at`);
  return all.error?.code === MISSING_COLUMN ? load(HABIT_SELECT) : all;
}

/** `habits` and `rows` are the ones in use. The ones that were put away are in `archived`. */
export function useHabits(userId?: string) {
  const state = useTable<Habit>("habits", "habits", userId, loadHabits);
  const all = state.rows;
  const [habits, archived] = useMemo(() => [all.filter((h) => !h.archived_at), all.filter((h) => h.archived_at)], [all]);
  return { ...state, rows: habits, habits, archived };
}

/** Check-ins of the last HISTORY_DAYS days, newest first. */
export function useHabitLogs(userId?: string) {
  const state = useTable<HabitLog>("habitLogs", "habit_logs", userId, (id) =>
    loadPages<HabitLog>((from, to) =>
      supabase
        .from("habit_logs")
        .select("id, habit_id, user_id, logged_date, count, notes")
        .eq("user_id", id)
        .gte("logged_date", daysAgo(HISTORY_DAYS))
        .order("logged_date", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { logs: state.rows, ...state };
}
