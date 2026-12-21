"use client";

import useSWR, { mutate as globalMutate } from "swr";
import { useEffect } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  status: string;
  priority?: string | null;
  due_date: string | null;
  scheduled_for?: string | null;
  completed_at?: string | null;
  snoozed_until?: string | null;
  project_id: string | null;
  content?: string | null;
  checklist?: ChecklistItem[] | null;
  estimated_minutes?: number | null;
  is_unsure?: boolean;
  google_calendar_event_id?: string | null;
  recurrence_rule?: string | null;
  recurrence_parent_id?: string | null;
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

export interface InboxItem {
  id: string;
  body: string;
  source: "typed" | "voice" | "share" | "import" | "ai";
  state: "inbox" | "processing" | "converted" | "dismissed";
  suggested_type: "task" | "note" | "idea" | null;
  extracted_data: Record<string, unknown>;
  converted_task_id: string | null;
  created_at: string;
  processed_at: string | null;
}

export interface Subject {
  id: string;
  name: string;
  exam_date: string | null;
  color: string;
  created_at?: string;
}

export interface Topic {
  id: string;
  subject_id: string;
  name: string;
  parent_id: string | null;
  confidence: "not_started" | "weak" | "medium" | "strong";
  last_studied_at: string | null;
  created_at?: string;
}

export interface StudySession {
  id: string;
  subject_id: string;
  duration_minutes: number;
  notes: string | null;
  date: string;
  created_at?: string;
}

export interface Assessment {
  id: string;
  subject_id: string;
  title: string;
  type: string;
  date: string;
  max_marks: number | null;
  obtained_marks: number | null;
  notes: string | null;
  created_at?: string;
}

export interface Assignment {
  id: string;
  subject_id: string;
  title: string;
  due_date: string;
  status: string;
  priority: string;
  created_at?: string;
}

const TASK_SELECT =
  "id, title, status, priority, due_date, scheduled_for, completed_at, snoozed_until, project_id, content, checklist, estimated_minutes, is_unsure, google_calendar_event_id, recurrence_rule, recurrence_parent_id, created_at, updated_at, projects!left(id, title)";

const INBOX_SELECT =
  "id, body, source, state, suggested_type, extracted_data, converted_task_id, created_at, processed_at";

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
      { event: "*", schema: "public", table: "inbox_items", filter: `user_id=eq.${userId}` },
      () => globalMutate(`inbox_items:${userId}`)
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "subjects", filter: `user_id=eq.${userId}` },
      () => {
        globalMutate(`subjects:${userId}`);
        globalMutate(`studyAll:${userId}`);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "topics", filter: `user_id=eq.${userId}` },
      () => {
        globalMutate(`topics:${userId}`);
        globalMutate(`studyAll:${userId}`);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "study_sessions", filter: `user_id=eq.${userId}` },
      () => {
        globalMutate(`studySessions:${userId}`);
        globalMutate(`studyAll:${userId}`);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "assessments", filter: `user_id=eq.${userId}` },
      () => {
        globalMutate(`assessments:${userId}`);
        globalMutate(`studyAll:${userId}`);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "assignments", filter: `user_id=eq.${userId}` },
      () => {
        globalMutate(`assignments:${userId}`);
        globalMutate(`studyAll:${userId}`);
      }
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

export function useInboxItems(userId?: string, fallback?: InboxItem[]) {
  const { data, mutate, isLoading } = useSWR<InboxItem[]>(
    userId ? `inbox_items:${userId}` : null,
    async () =>
      ((await supabase.from("inbox_items").select(INBOX_SELECT).eq("user_id", userId!).order("created_at", { ascending: false }).limit(100)).data ?? []) as InboxItem[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { items: data ?? [], mutate, isLoading };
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

// ── Study Tracker Hooks ──────────────────────────────────────────────

export function useSubjects(userId?: string, fallback?: Subject[]) {
  const { data, mutate } = useSWR<Subject[]>(
    userId ? `subjects:${userId}` : null,
    async () =>
      ((await supabase.from("subjects").select("id, name, exam_date, color, created_at").eq("user_id", userId!).order("name")).data ?? []) as Subject[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { subjects: data ?? [], mutate };
}

export function useTopics(userId?: string, fallback?: Topic[]) {
  const { data, mutate } = useSWR<Topic[]>(
    userId ? `topics:${userId}` : null,
    async () =>
      ((await supabase.from("topics").select("id, subject_id, name, parent_id, confidence, last_studied_at, created_at").eq("user_id", userId!).order("created_at", { ascending: false })).data ?? []) as Topic[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { topics: data ?? [], mutate };
}

export function useStudySessions(userId?: string, fallback?: StudySession[]) {
  const { data, mutate } = useSWR<StudySession[]>(
    userId ? `studySessions:${userId}` : null,
    async () =>
      ((await supabase.from("study_sessions").select("id, subject_id, duration_minutes, notes, date, created_at").eq("user_id", userId!).order("date", { ascending: false })).data ?? []) as StudySession[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { sessions: data ?? [], mutate };
}

export function useAssessments(userId?: string, fallback?: Assessment[]) {
  const { data, mutate } = useSWR<Assessment[]>(
    userId ? `assessments:${userId}` : null,
    async () =>
      ((await supabase.from("assessments").select("id, subject_id, title, type, date, max_marks, obtained_marks, notes, created_at").eq("user_id", userId!).order("date", { ascending: false })).data ?? []) as Assessment[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { assessments: data ?? [], mutate };
}

export function useAssignments(userId?: string, fallback?: Assignment[]) {
  const { data, mutate } = useSWR<Assignment[]>(
    userId ? `assignments:${userId}` : null,
    async () =>
      ((await supabase.from("assignments").select("id, subject_id, title, due_date, status, priority, created_at").eq("user_id", userId!).order("due_date", { ascending: false })).data ?? []) as Assignment[],
    { fallbackData: fallback, revalidateOnFocus: true, dedupingInterval: 5000 }
  );
  useRealtime(userId);
  return { assignments: data ?? [], mutate };
}
