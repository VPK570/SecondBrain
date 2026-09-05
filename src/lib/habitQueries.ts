"use client";

import useSWR, { mutate as globalMutate } from "swr";
import { useEffect } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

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

const channels = new Map<string, { ch: RealtimeChannel; refs: number }>();

function ensureRealtime(userId: string) {
  const key = `rt:habits:${userId}`;
  const existing = channels.get(key);
  if (existing) {
    existing.refs++;
    return () => {
      existing.refs--;
      if (existing.refs <= 0) {
        supabase.removeChannel(existing.ch);
        channels.delete(key);
      }
    };
  }
  const ch = supabase
    .channel(key)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "habits", filter: `user_id=eq.${userId}` },
      () => globalMutate(`habits:${userId}`)
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "habit_logs", filter: `user_id=eq.${userId}` },
      () => globalMutate(`habitLogs:${userId}`)
    )
    .subscribe();
  channels.set(key, { ch, refs: 1 });
  return () => {
    const e = channels.get(key);
    if (!e) return;
    e.refs--;
    if (e.refs <= 0) {
      supabase.removeChannel(e.ch);
      channels.delete(key);
    }
  };
}

function useRealtime(userId?: string) {
  useEffect(() => (userId ? ensureRealtime(userId) : () => {}), [userId]);
}

export function useHabits(userId?: string, fallback?: Habit[]) {
  const { data, mutate, isLoading } = useSWR<Habit[]>(
    userId ? `habits:${userId}` : null,
    async () =>
      ((await supabase.from("habits").select("id, name, icon, frequency, target_count, created_at").eq("user_id", userId!).order("created_at", { ascending: false })).data ?? []) as Habit[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { habits: data ?? [], mutate, isLoading };
}

export function useHabitLogs(userId?: string, fallback?: HabitLog[]) {
  const { data, mutate } = useSWR<HabitLog[]>(
    userId ? `habitLogs:${userId}` : null,
    async () =>
      ((await supabase.from("habit_logs").select("id, habit_id, user_id, logged_date, count, notes").eq("user_id", userId!).order("logged_date", { ascending: false })).data ?? []) as HabitLog[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { logs: data ?? [], mutate };
}
