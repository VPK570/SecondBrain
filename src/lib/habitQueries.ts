"use client";

import { createClient } from "@/lib/supabase/client";
import { daysAgo } from "@/lib/dates";
import { HISTORY_DAYS } from "@/lib/queries";
import { loadPages } from "@/lib/rows";
import { useTable } from "@/lib/useTable";

const supabase = createClient();

export interface Habit {
  id: string;
  name: string;
  icon: string;
  frequency: "daily" | "weekly" | "monthly";
  target_count: number;
  created_at: string;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  user_id: string;
  logged_date: string;
  count: number;
  notes: string | null;
}

export function useHabits(userId?: string) {
  const state = useTable<Habit>("habits", "habits", userId, (id) =>
    loadPages<Habit>((from, to) =>
      supabase
        .from("habits")
        .select("id, name, icon, frequency, target_count, created_at")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { habits: state.rows, ...state };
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
