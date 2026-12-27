"use client";

import { useTableRealtime } from "@/lib/realtime";
import { useRows, type LoadResult, type RowsState } from "@/lib/rows";

/**
 * The usual list hook: one user's rows from `table`, shown from the device
 * first, then refreshed, then kept live. The cache key is `<name>:<userId>`.
 */
export function useTable<T>(
  name: string,
  table: string,
  userId: string | undefined,
  load: (userId: string) => PromiseLike<LoadResult<T>>
): RowsState<T> {
  const key = userId ? `${name}:${userId}` : null;
  const state = useRows<T>(key, () => load(userId!));
  useTableRealtime(userId, table, key ? [key] : []);
  return state;
}
