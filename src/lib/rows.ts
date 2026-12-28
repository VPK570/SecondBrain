"use client";

import { useCallback, useMemo } from "react";
import useSWR, { type KeyedMutator } from "swr";
import { toLoadError, type DbError, type LoadError } from "@/lib/dbError";
import { withChanges } from "@/lib/offline/changes";
import { databaseAnswered, useWaitingChanges } from "@/lib/offline/outbox";
import { readSavedRows, savedRowsEpoch, writeSavedRows } from "@/lib/savedRows";
import { explainDbError, sessionProblem } from "@/lib/sessionProblem";

export type { DbError, LoadError } from "@/lib/dbError";

export interface LoadResult<T> {
  data: T[] | null;
  error: DbError | null;
}

export interface RowsState<T> {
  rows: T[];
  /** "ready" as soon as there is a saved or fresh list to show, even an empty one. */
  status: "loading" | "ready" | "error";
  /** Showing an older list because the refresh failed. `error` says why. */
  stale: boolean;
  error: LoadError | null;
  retry: () => void;
  mutate: KeyedMutator<T[]>;
}

/** Supabase's default limit: it silently cuts longer answers off here. */
const PAGE = 1000;

/** Loads a list of any length, page by page. The query needs a fixed order, so end it with `.order("id")`. */
export async function loadPages<T extends { id: string }>(
  page: (from: number, to: number) => PromiseLike<LoadResult<T>>
): Promise<LoadResult<T>> {
  let rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error || !data) return { data: null, error };
    rows = rows.concat(data);
    if (data.length < PAGE) break;
  }
  return { data: rows.length > PAGE ? uniqueById(rows) : rows, error: null };
}

/** A row added while loading moves the pages along, so one row can come twice. */
export function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen: Record<string, true> = {};
  return rows.filter((row) => (seen[row.id] ? false : (seen[row.id] = true)));
}

/** One load: returns the rows and saves them, or throws a LoadError. */
export async function fetchRows<T>(key: string, load: () => PromiseLike<LoadResult<T>>): Promise<T[]> {
  const startedAt = savedRowsEpoch();
  let result: LoadResult<T>;
  try {
    result = await load();
  } catch (e) {
    throw toLoadError(e);
  }
  if (result.error || !result.data) throw await explainDbError(result.error);
  // Without a valid session, Row Level Security answers with no rows and no error.
  if (result.data.length === 0) {
    const problem = await sessionProblem();
    if (problem) throw problem;
  }
  writeSavedRows(key, result.data, startedAt);
  databaseAnswered();
  return result.data;
}

/** The rows saved for a list. The tasks of a project that was never opened are in the list of all tasks. */
function savedList<T>(key: string): T[] | undefined {
  const saved = readSavedRows<T>(key);
  const [name, userId, projectId] = key.split(":");
  if (saved || name !== "projectTasks") return saved;
  return readSavedRows<T & { project_id?: string }>(`tasks:${userId}`)?.filter((task) => task.project_id === projectId);
}

const EMPTY: never[] = [];

/** Works out what a list should show. */
export function rowsView<T>(fresh: T[] | undefined, saved: T[] | undefined, error: LoadError | undefined) {
  const rows = fresh ?? saved;
  const status: RowsState<T>["status"] = rows ? "ready" : error ? "error" : "loading";
  return { rows: rows ?? (EMPTY as T[]), status, stale: Boolean(rows && error), error: error ?? null };
}

/**
 * A list that shows the rows saved on this device at once, then refreshes them.
 * Changes that still wait for a connection are in it too.
 * Pass a null key while the user isn't known yet.
 */
export function useRows<T>(key: string | null, load: () => PromiseLike<LoadResult<T>>): RowsState<T> {
  const saved = useMemo(() => (key ? savedList<T>(key) : undefined), [key]);
  const { data, error, mutate } = useSWR<T[], LoadError>(key, (k: string) => fetchRows(k, load), {
    // The app turns this on, but here it would show one key's rows under another.
    keepPreviousData: false,
    revalidateOnFocus: true,
    dedupingInterval: 5000,
    // Trying again can't fix a missing column or a missing sign-in.
    shouldRetryOnError: (e: unknown) => {
      const kind = (e as LoadError).kind;
      return kind === "offline" || kind === "unknown";
    },
  });
  const retry = useCallback(() => void mutate(), [mutate]);
  const view = rowsView(data, saved, error);
  const waiting = useWaitingChanges();
  const rows = useMemo(
    () => (key && view.status === "ready" ? withChanges(key, view.rows, waiting, readSavedRows) : view.rows),
    [key, view.status, view.rows, waiting]
  );
  return { ...view, rows, retry, mutate };
}
