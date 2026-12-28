import { mutate as swrMutate } from "swr";
import { describeDbError, type DbError } from "@/lib/dbError";
import type { NewChange } from "@/lib/offline/changes";
import { keepChanges, mustWait } from "@/lib/offline/outbox";
import { isNetworkError } from "@/lib/offline/queue";
import { readSavedRows } from "@/lib/savedRows";
import { explainDbError } from "@/lib/sessionProblem";
import { toast } from "@/lib/toast";

/** Shape of any awaited Supabase query builder result. */
export interface DbResult<D = unknown> {
  data: D | null;
  error: DbError | null;
}

export interface MutationOptions<T, D> {
  /** SWR cache key to update optimistically and revalidate afterwards. Several when lists overlap. */
  key?: string | string[] | null;
  /** Additional keys to revalidate after success (no optimistic update). */
  revalidateKeys?: string[];
  /**
   * Pure function applied to the list on screen before the request runs: the
   * loaded rows, or the saved ones while those are still loading. Not called
   * for a list that shows nothing yet.
   */
  optimistic?: (current: T | undefined) => T;
  /** The Supabase call. End inserts/updates with `.select()` so RLS blocks are detectable. */
  request: () => PromiseLike<DbResult<D>>;
  /**
   * The same change as rows, to keep on the device when there is no connection.
   * The lists show it at once, and sendChanges.ts sends it later. Without this,
   * the change fails offline. Never pass it for anything but our own tables.
   */
  offline?: NewChange[];
  /**
   * When true (default), a null result or an empty array counts as failure.
   * Supabase returns no error when RLS filters out an update/insert, only
   * empty data, so this is how silent blocks are caught. Pass false for
   * deletes or calls that don't `.select()`.
   */
  expectData?: boolean;
  successMsg?: string;
  /** Prefix for the error toast; the DB message is appended. */
  errorMsg?: string;
  /** Set false to suppress the error toast (caller handles it). */
  toastOnError?: boolean;
}

export type MutationResult<D> =
  /** `waits`: kept on the device, so there is no answer yet. What comes after such a change is done when it is sent. */
  { ok: true; data: D | null; waits?: true } | { ok: false; error: string; waits?: undefined };

export const SILENT_BLOCK_MESSAGE =
  "The change was not saved (no rows returned). You may be signed out or lack permission.";

export function isEmptyResult(data: unknown) {
  return data === null || data === undefined || (Array.isArray(data) && data.length === 0);
}

const NOTHING_SHOWN = new Error("no list to update yet");

interface Applied {
  /** Lets the list load again. Call it as soon as the request has ended. */
  release: () => Promise<unknown>;
  putBack: () => Promise<unknown>;
}

const NOT_APPLIED: Applied = { release: async () => {}, putBack: async () => {} };

/**
 * Changes one cached list now. Until it is released, SWR ignores what loads of
 * that list answer: they may have read it before the change was saved, and
 * would take the change off the screen for a moment.
 */
async function applyNow<T>(key: string, optimistic: (current: T | undefined) => T): Promise<Applied> {
  let before: T | undefined;
  try {
    await swrMutate<T>(
      key,
      (current) => {
        const shown = current ?? (readSavedRows(key) as T | undefined);
        // Changing a list that hasn't loaded would show it as empty or with one row.
        if (shown === undefined) throw NOTHING_SHOWN;
        before = current;
        return optimistic(shown);
      },
      { revalidate: false }
    );
  } catch (e) {
    if (e !== NOTHING_SHOWN) throw e;
    return NOT_APPLIED;
  }
  let end = () => {};
  const saving = new Promise<undefined>((resolve) => (end = () => resolve(undefined)));
  const held = swrMutate(key, saving, { populateCache: false, revalidate: false });
  return {
    release: () => {
      end();
      return held;
    },
    putBack: () => swrMutate<T>(key, before, { revalidate: false }),
  };
}

export async function runMutation<T = unknown, D = unknown>(
  opts: MutationOptions<T, D>
): Promise<MutationResult<D>> {
  const {
    key,
    revalidateKeys = [],
    optimistic,
    request,
    offline = [],
    expectData = true,
    successMsg,
    errorMsg = "Couldn't save",
    toastOnError = true,
  } = opts;

  const keep = async (): Promise<MutationResult<D> | null> => {
    if (!offline.length || !(await keepChanges(offline))) return null;
    if (successMsg) toast.success(successMsg);
    return { ok: true, data: null, waits: true };
  };
  // Also when something earlier for the same row still waits, so they arrive in order.
  if (navigator.onLine === false || mustWait(offline)) {
    const kept = await keep();
    if (kept) return kept;
  }

  const keys = !key ? [] : Array.isArray(key) ? key : [key];
  const applied = optimistic ? await Promise.all(keys.map((k) => applyNow(k, optimistic))) : [];

  let failure: string | null = null;
  let unreachable = false;
  let data: D | null = null;
  try {
    const res = await request();
    unreachable = Boolean(res.error && isNetworkError(res.error.message));
    if (res.error) failure = describeDbError(res.error, await explainDbError(res.error));
    else if (expectData && isEmptyResult(res.data)) failure = SILENT_BLOCK_MESSAGE;
    else data = res.data;
  } catch (e) {
    failure = describeDbError(e);
    unreachable = isNetworkError((e as Error)?.message);
  }
  await Promise.all(applied.map(({ release }) => release()));

  if (failure !== null) {
    // Shown as a waiting change first, so taking it out of the loaded list can't be seen.
    const kept = unreachable ? await keep() : null;
    await Promise.all(applied.map(({ putBack }) => putBack()));
    if (kept) return kept;
    if (toastOnError) toast.error(`${errorMsg}: ${failure}`);
    keys.forEach((k) => void swrMutate(k));
    return { ok: false, error: failure };
  }

  if (successMsg) toast.success(successMsg);
  keys.concat(revalidateKeys).forEach((k) => void swrMutate(k));
  return { ok: true, data };
}
