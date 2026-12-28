"use client";

import { useEffect, useRef } from "react";
import { daysAgo } from "@/lib/dates";
import { runMutation, type DbResult } from "@/lib/mutate";
import { add, edit } from "@/lib/offline/changes";
import { newClientId } from "@/lib/offline/queue";
import { HISTORY_DAYS } from "@/lib/queries";
import { loadPages } from "@/lib/rows";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { useTable } from "@/lib/useTable";

const supabase = createClient();

/** One time the timer ran. It is still running while `ended_at` is null. */
export interface FocusSession {
  id: string;
  task_id: string | null;
  title: string;
  started_at: string;
  ended_at: string | null;
}

const SELECT = "id, task_id, title, started_at, ended_at";
const keyOf = (userId: string) => `focus_sessions:${userId}`;

/** A timer that was never stopped counts for this long, not until someone noticed. */
export const MAX_FOCUS_MINUTES = 4 * 60;
const MAX_MS = MAX_FOCUS_MINUTES * 60_000;

/** The timers of the last HISTORY_DAYS days, newest first. */
export function useFocusSessions(userId?: string) {
  const state = useTable<FocusSession>("focus_sessions", "focus_sessions", userId, (id) =>
    loadPages<FocusSession>((from, to) =>
      supabase
        .from("focus_sessions")
        .select(SELECT)
        .eq("user_id", id)
        .gte("started_at", daysAgo(HISTORY_DAYS))
        .order("started_at", { ascending: false })
        .order("id")
        .range(from, to)
    )
  );
  return { sessions: state.rows, ...state };
}

export function runningFocus(sessions: FocusSession[]): FocusSession | null {
  return sessions.find((session) => session.ended_at === null) ?? null;
}

/** When a timer stopped at `now` ends. `forgotten` means it ran past the limit and was cut to it. */
export function focusEnd(startedAt: string, now: Date): { endedAt: string; forgotten: boolean } {
  const start = new Date(startedAt).getTime();
  const elapsed = now.getTime() - start;
  // This device's clock can be behind the one that started the timer.
  const counted = Math.min(Math.max(0, elapsed), MAX_MS);
  return { endedAt: new Date(start + counted).toISOString(), forgotten: elapsed > MAX_MS };
}

/** The minutes a session counts for. One that is running counts up to `now`. */
export function focusMinutes(session: Pick<FocusSession, "started_at" | "ended_at">, now: Date): number {
  const { endedAt } = focusEnd(session.started_at, session.ended_at ? new Date(session.ended_at) : now);
  return (new Date(endedAt).getTime() - new Date(session.started_at).getTime()) / 60_000;
}

function sayForgotten(title: string) {
  toast.info(`The timer for ${title} was left running, so it counts as ${MAX_FOCUS_MINUTES / 60} hours.`);
}

// Starting and stopping quickly must reach the database in that order.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = queue.then(work, work);
  queue = mine.catch(() => {});
  return mine;
}

type Sessions = DbResult<FocusSession[]>;

/** Ends a session that is still running. Changes nothing if another device was first. */
async function endSession(id: string, endedAt: string): Promise<Sessions> {
  return supabase.from("focus_sessions").update({ ended_at: endedAt }).eq("id", id).is("ended_at", null).select(SELECT);
}

/** Stops whatever is running, on any device, then starts `next`. */
async function replaceRunning(userId: string, next: FocusSession, now: Date): Promise<Sessions & { forgot?: string }> {
  let forgot: string | undefined;
  for (let attempt = 1; ; attempt++) {
    const found: Sessions = await supabase
      .from("focus_sessions")
      .select(SELECT)
      .eq("user_id", userId)
      .is("ended_at", null);
    if (found.error) return found;
    const running = found.data?.[0];
    if (running) {
      const { endedAt, forgotten } = focusEnd(running.started_at, now);
      // Another device already started this task: join that timer.
      if (running.task_id === next.task_id && !forgotten) return { data: [running], error: null };
      const ended = await endSession(running.id, endedAt);
      if (ended.error) return ended;
      if (forgotten && ended.data?.length) forgot = running.title;
    }
    const started: Sessions = await supabase
      .from("focus_sessions")
      .insert({ ...next, user_id: userId })
      .select(SELECT);
    // The database allows one running timer. Another device started one just now, so stop that one too.
    if (started.error?.code === "23505" && attempt < 3) continue;
    return { ...started, forgot };
  }
}

/**
 * Saves a timer that was started without a connection and still runs. Whichever
 * timer was started last goes on. The other one ended when that one started.
 */
export async function sendTimer(userId: string, mine: Omit<FocusSession, "ended_at">): Promise<Sessions> {
  const startedAt = new Date(mine.started_at);
  for (let attempt = 1; ; attempt++) {
    const found: Sessions = await supabase
      .from("focus_sessions")
      .select(SELECT)
      .eq("user_id", userId)
      .is("ended_at", null);
    if (found.error) return found;
    const other = found.data?.[0];
    if (other?.id === mine.id) return found;
    const isLast = !other || new Date(other.started_at) <= startedAt;
    if (other && isLast) {
      const ended = await endSession(other.id, focusEnd(other.started_at, startedAt).endedAt);
      if (ended.error) return ended;
    }
    const ended_at = isLast ? null : focusEnd(mine.started_at, new Date(other.started_at)).endedAt;
    const saved: Sessions = await supabase
      .from("focus_sessions")
      .upsert({ ...mine, ended_at, user_id: userId }, { onConflict: "id" })
      .select(SELECT);
    if (saved.error?.code === "23505" && attempt < 3) continue;
    return saved;
  }
}

/** Starts the timer for a task, and stops the one that is running. */
export async function startFocus(userId: string, task: { id: string; title: string }): Promise<FocusSession | null> {
  const now = new Date();
  const next: FocusSession = {
    id: newClientId(),
    task_id: task.id,
    title: task.title,
    started_at: now.toISOString(),
    ended_at: null,
  };
  let forgot: string | undefined;
  const res = await runMutation<FocusSession[], FocusSession[]>({
    key: keyOf(userId),
    optimistic: (list) => {
      const rows = list ?? [];
      const running = runningFocus(rows);
      if (running?.task_id === task.id && !focusEnd(running.started_at, now).forgotten) return rows;
      return [next].concat(
        rows.map((row) => (row.ended_at ? row : { ...row, ended_at: focusEnd(row.started_at, now).endedAt }))
      );
    },
    request: () =>
      inTurn(async () => {
        const result = await replaceRunning(userId, next, now);
        forgot = result.forgot;
        return result;
      }),
    offline: [add(userId, "focus_sessions", next.id, { task_id: next.task_id, title: next.title, started_at: next.started_at })],
    errorMsg: "Couldn't start the timer",
  });
  if (!res.ok) return null;
  if (res.waits) return next;
  if (forgot) sayForgotten(forgot);
  return res.data?.[0] ?? null;
}

/** Stops a timer. Also true when another device had already stopped it. */
export function stopFocus(userId: string, session: FocusSession): Promise<boolean> {
  return stop(userId, session, true);
}

async function stop(userId: string, session: FocusSession, toastOnError: boolean): Promise<boolean> {
  const { endedAt, forgotten } = focusEnd(session.started_at, new Date());
  let stoppedHere = false;
  const res = await runMutation<FocusSession[], FocusSession[]>({
    key: keyOf(userId),
    optimistic: (list) =>
      (list ?? []).map((row) => (row.id === session.id && !row.ended_at ? { ...row, ended_at: endedAt } : row)),
    request: () =>
      inTurn(async () => {
        const ended = await endSession(session.id, endedAt);
        stoppedHere = Boolean(ended.data?.length);
        if (ended.error || stoppedHere) return ended;
        const already: Sessions = await supabase.from("focus_sessions").select(SELECT).eq("id", session.id);
        return already;
      }),
    offline: [{ ...edit(userId, "focus_sessions", session.id, { ended_at: endedAt }), onlyRunning: true }],
    errorMsg: "Couldn't stop the timer",
    toastOnError,
  });
  if (res.ok && (stoppedHere || res.waits) && forgotten) sayForgotten(session.title);
  return res.ok;
}

/** Stops a timer that was left running past the limit, once, and says so. */
export function useStopForgotten(userId: string, sessions: FocusSession[], now: Date) {
  const tried = useRef<string | null>(null);
  const running = runningFocus(sessions);
  const forgotten = running && focusEnd(running.started_at, now).forgotten ? running : null;
  useEffect(() => {
    if (!forgotten || tried.current === forgotten.id) return;
    tried.current = forgotten.id;
    void stop(userId, forgotten, false);
  }, [userId, forgotten]);
}
