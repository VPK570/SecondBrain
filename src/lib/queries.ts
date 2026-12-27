"use client";

import { createClient } from "@/lib/supabase/client";
import { daysAgo } from "@/lib/dates";
import { useTableRealtime } from "@/lib/realtime";
import { loadPages, uniqueById, useRows, type LoadResult } from "@/lib/rows";
import { useTable } from "@/lib/useTable";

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

/** Finished tasks and habit check-ins older than this stay in the database but aren't loaded. */
export const HISTORY_DAYS = 400;
/** Sorted-out inbox items to show next to everything still waiting. */
const RECENT_INBOX = 100;

type Dated = { id: string; created_at?: string };

/** Joins two lists that were loaded apart, newest first. */
function joinNewestFirst<T extends Dated>(a: LoadResult<T>, b: LoadResult<T>): LoadResult<T> {
  const error = a.error ?? b.error;
  if (error || !a.data || !b.data) return { data: null, error };
  const rows = uniqueById(a.data.concat(b.data));
  rows.sort((x, y) => {
    const xAt = x.created_at ?? "";
    const yAt = y.created_at ?? "";
    return xAt === yAt ? 0 : xAt < yAt ? 1 : -1;
  });
  return { data: rows, error: null };
}

/** Every open task, however many there are, plus those finished in the last HISTORY_DAYS. */
export async function loadTasks(userId: string, projectId?: string): Promise<LoadResult<Task>> {
  const query = () => {
    const all = supabase.from("tasks").select(TASK_SELECT).eq("user_id", userId);
    return projectId ? all.eq("project_id", projectId) : all;
  };
  const since = daysAgo(HISTORY_DAYS);
  const [open, done] = await Promise.all([
    loadPages<Task>((from, to) =>
      query()
        .or("status.is.null,status.neq.done")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
    loadPages<Task>((from, to) =>
      query()
        .eq("status", "done")
        // Tasks finished before completed_at existed don't have one.
        .or(`completed_at.gte.${since},and(completed_at.is.null,created_at.gte.${since})`)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
  ]);
  return joinNewestFirst(open, done);
}

/** Everything still in the inbox, plus the latest items already sorted out. */
export async function loadInbox(userId: string): Promise<LoadResult<InboxItem>> {
  const query = () => supabase.from("inbox_items").select(INBOX_SELECT).eq("user_id", userId);
  const [waiting, sorted] = await Promise.all([
    loadPages<InboxItem>((from, to) =>
      query()
        .in("state", ["inbox", "processing"])
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
    query()
      .in("state", ["converted", "dismissed"])
      .order("created_at", { ascending: false })
      .limit(RECENT_INBOX) as PromiseLike<LoadResult<InboxItem>>,
  ]);
  return joinNewestFirst(waiting, sorted);
}

export function useTasks(userId?: string) {
  const state = useTable<Task>("tasks", "tasks", userId, (id) => loadTasks(id));
  return { tasks: state.rows, ...state };
}

export function useProjectTasks(userId: string | undefined, projectId: string | null | undefined) {
  const key = userId && projectId ? `projectTasks:${userId}:${projectId}` : null;
  const state = useRows<Task>(key, () => loadTasks(userId!, projectId!));
  useTableRealtime(userId, "tasks", key ? [key] : []);
  return { tasks: state.rows, ...state };
}

export function useProjects(userId?: string) {
  const state = useTable<Project>("projects", "projects", userId, (id) =>
    loadPages<Project>((from, to) =>
      supabase
        .from("projects")
        .select("id, title, status, notes, created_at")
        .eq("user_id", id)
        .order("title")
        .order("id")
        .range(from, to)
    )
  );
  return { projects: state.rows, ...state };
}

export function useInboxItems(userId?: string) {
  const state = useTable<InboxItem>("inbox_items", "inbox_items", userId, (id) => loadInbox(id));
  return { items: state.rows, ...state };
}

// ── Study Tracker Hooks ──────────────────────────────────────────────

export function useSubjects(userId?: string) {
  const state = useTable<Subject>("subjects", "subjects", userId, (id) =>
    loadPages<Subject>((from, to) =>
      supabase
        .from("subjects")
        .select("id, name, exam_date, color, created_at")
        .eq("user_id", id)
        .order("name")
        .order("id")
        .range(from, to)
    )
  );
  return { subjects: state.rows, ...state };
}

export function useTopics(userId?: string) {
  const state = useTable<Topic>("topics", "topics", userId, (id) =>
    loadPages<Topic>((from, to) =>
      supabase
        .from("topics")
        .select("id, subject_id, name, parent_id, confidence, last_studied_at, created_at")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { topics: state.rows, ...state };
}

export function useStudySessions(userId?: string) {
  const state = useTable<StudySession>("studySessions", "study_sessions", userId, (id) =>
    loadPages<StudySession>((from, to) =>
      supabase
        .from("study_sessions")
        .select("id, subject_id, duration_minutes, notes, date, created_at")
        .eq("user_id", id)
        .order("date", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { sessions: state.rows, ...state };
}

export function useAssessments(userId?: string) {
  const state = useTable<Assessment>("assessments", "assessments", userId, (id) =>
    loadPages<Assessment>((from, to) =>
      supabase
        .from("assessments")
        .select("id, subject_id, title, type, date, max_marks, obtained_marks, notes, created_at")
        .eq("user_id", id)
        .order("date", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { assessments: state.rows, ...state };
}

export function useAssignments(userId?: string) {
  const state = useTable<Assignment>("assignments", "assignments", userId, (id) =>
    loadPages<Assignment>((from, to) =>
      supabase
        .from("assignments")
        .select("id, subject_id, title, due_date, status, priority, created_at")
        .eq("user_id", id)
        .order("due_date", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { assignments: state.rows, ...state };
}
