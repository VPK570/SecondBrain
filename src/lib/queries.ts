"use client";

import useSWR, { mutate as globalMutate } from "swr";
import { useEffect } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

export interface Task {
  id: string;
  title: string;
  status: string;
  priority?: string | null;
  due_date: string | null;
  project_id: string | null;
  content?: string | null;
  is_unsure?: boolean;
  created_at?: string;
  updated_at?: string;
  projects?:
    | { id: string; title: string }[]
    | { id: string; title: string }
    | null;
}

export interface Project {
  id: string;
  title: string;
  status?: string;
  notes?: string | null;
  created_at?: string;
}

export interface InboxDump {
  id: string;
  raw_text: string;
  created_at: string;
}

const TASK_SELECT =
  "id, title, status, priority, due_date, project_id, content, is_unsure, created_at, projects!left(id, title)";

// ponytail: one realtime channel per user, refcounted; any table change
// revalidates the matching SWR key so the cache mirrors the DB.
const channels = new Map<string, { ch: RealtimeChannel; refs: number }>();

function ensureRealtime(userId: string) {
  const key = `rt:${userId}`;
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
      { event: "*", schema: "public", table: "tasks", filter: `user_id=eq.${userId}` },
      () => globalMutate(`tasks:${userId}`)
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "projects", filter: `user_id=eq.${userId}` },
      () => globalMutate(`projects:${userId}`)
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "inbox_dumps", filter: `user_id=eq.${userId}` },
      () => globalMutate(`inbox_dumps:${userId}`)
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

export function useTasks(userId?: string, fallback?: Task[]) {
  const { data, mutate, isLoading } = useSWR<Task[]>(
    userId ? `tasks:${userId}` : null,
    async () =>
      ((await supabase.from("tasks").select(TASK_SELECT).eq("user_id", userId!).order("created_at", { ascending: false })).data ?? []) as Task[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { tasks: data ?? [], mutate, isLoading };
}

export function useProjects(userId?: string, fallback?: Project[]) {
  const { data, mutate } = useSWR<Project[]>(
    userId ? `projects:${userId}` : null,
    async () =>
      ((await supabase.from("projects").select("id, title, status, notes, created_at").eq("user_id", userId!).order("title")).data ?? []) as Project[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { projects: data ?? [], mutate };
}

export function useInboxDumps(userId?: string, fallback?: InboxDump[]) {
  const { data } = useSWR<InboxDump[]>(
    userId ? `inbox_dumps:${userId}` : null,
    async () =>
      ((await supabase.from("inbox_dumps").select("id, raw_text, created_at").eq("user_id", userId!).order("created_at", { ascending: false }).limit(5)).data ?? []) as InboxDump[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { inboxDumps: data ?? [] };
}

export function useProjectTasks(userId: string | undefined, projectId: string, fallback?: Task[]) {
  const { data, mutate } = useSWR<Task[]>(
    userId ? `projectTasks:${userId}:${projectId}` : null,
    async () =>
      ((await supabase.from("tasks").select(TASK_SELECT).eq("user_id", userId!).eq("project_id", projectId).order("created_at", { ascending: false })).data ?? []) as Task[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { tasks: data ?? [], mutate };
}
