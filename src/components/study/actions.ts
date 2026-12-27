"use client";

import { mutate } from "swr";
import { runMutation } from "@/lib/mutate";
import { add, edit, remove } from "@/lib/offline/changes";
import { newClientId } from "@/lib/offline/queue";
import type { Assessment, Assignment, StudySession, Subject, Topic } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import { withSubtopics } from "./studyFacts";

interface Tables {
  subjects: Subject;
  topics: Topic;
  study_sessions: StudySession;
  assessments: Assessment;
  assignments: Assignment;
}
type Table = keyof Tables;

/** The names the lists have in the cache, and what a row is called in an error. */
const LISTS: Record<Table, { key: string; what: string }> = {
  subjects: { key: "subjects", what: "the subject" },
  topics: { key: "topics", what: "the topic" },
  study_sessions: { key: "studySessions", what: "the study time" },
  assessments: { key: "assessments", what: "the test" },
  assignments: { key: "assignments", what: "the assignment" },
};
const keyOf = (table: Table, userId: string) => `${LISTS[table].key}:${userId}`;

/** Changes a row, or adds one when `id` is null. Null if it wasn't saved. */
export async function saveRow<T extends Table>(
  table: T,
  userId: string,
  id: string | null,
  values: Partial<Tables[T]>
): Promise<{ id: string } | null> {
  const from = () => createClient().from(table);
  const columns = values as Record<string, unknown>;
  const newId = newClientId();
  const res = await runMutation<{ id: string }[], { id: string }[]>({
    key: keyOf(table, userId),
    // A new row shows up when the list has loaded again.
    optimistic: id ? (rows) => (rows ?? []).map((row) => (row.id === id ? { ...row, ...values } : row)) : undefined,
    request: () =>
      id
        ? from().update(columns).eq("id", id).select("id")
        : from().insert({ id: newId, ...columns, user_id: userId }).select("id"),
    offline: [id ? edit(userId, table, id, columns) : add(userId, table, newId, columns)],
    errorMsg: `Couldn't save ${LISTS[table].what}`,
  });
  if (!res.ok) return null;
  return res.waits ? { id: id ?? newId } : (res.data?.[0] ?? null);
}

/** Deletes a row. The database also deletes what belongs to it. */
export async function deleteRow(table: Table, userId: string, id: string): Promise<boolean> {
  const others: Table[] = table === "subjects" ? ["topics", "study_sessions", "assessments", "assignments"] : [];
  const res = await runMutation<{ id: string }[]>({
    key: keyOf(table, userId),
    optimistic: (rows) => {
      const list = rows ?? [];
      const gone = table === "topics" ? withSubtopics(list as Topic[], id) : [id];
      return list.filter((row) => gone.indexOf(row.id) < 0);
    },
    revalidateKeys: others.map((other) => keyOf(other, userId)),
    request: () => createClient().from(table).delete().eq("id", id).select("id"),
    offline: [remove(userId, table, id)],
    errorMsg: `Couldn't delete ${LISTS[table].what}`,
  });
  return res.ok;
}

export interface StudyTime {
  subject_id: string;
  duration_minutes: number;
  date: string;
  notes: string | null;
}

/** Saves study time, and links it to the topics it was spent on. */
export async function logStudy(userId: string, time: StudyTime, topicIds: string[]): Promise<boolean> {
  const session = await saveRow("study_sessions", userId, null, time);
  if (!session) return false;
  if (!topicIds.length) return true;

  const supabase = createClient();
  // The time itself is saved, so a problem from here on is only told.
  await runMutation({
    request: () =>
      supabase
        .from("session_topics")
        .insert(topicIds.map((topic_id) => ({ session_id: session.id, topic_id })))
        .select("session_id"),
    offline: topicIds.map((topic_id) =>
      add(userId, "session_topics", `${session.id}:${topic_id}`, { session_id: session.id, topic_id })
    ),
    errorMsg: "The time is saved, but not its topics",
  });
  const now = { last_studied_at: new Date().toISOString() };
  await runMutation({
    request: () => supabase.from("topics").update(now).in("id", topicIds).select("id"),
    offline: topicIds.map((id) => edit(userId, "topics", id, now)),
    errorMsg: "The time is saved, but the topics still show their old date",
  });
  void mutate(keyOf("topics", userId));
  return true;
}
