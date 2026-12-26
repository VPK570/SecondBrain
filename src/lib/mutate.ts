import { mutate as swrMutate } from "swr";
import { describeDbError, type DbError } from "@/lib/dbError";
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

export type MutationResult<D> = { ok: true; data: D | null } | { ok: false; error: string };

export const SILENT_BLOCK_MESSAGE =
  "The change was not saved (no rows returned). You may be signed out or lack permission.";

export function isEmptyResult(data: unknown) {
  return data === null || data === undefined || (Array.isArray(data) && data.length === 0);
}

const NOTHING_SHOWN = new Error("no list to update yet");

/** Changes one cached list now. Returns how to put it back. */
async function applyNow<T>(key: string, optimistic: (current: T | undefined) => T) {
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
    return async () => {};
  }
  return async () => {
    await swrMutate<T>(key, before, { revalidate: false });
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
    expectData = true,
    successMsg,
    errorMsg = "Couldn't save",
    toastOnError = true,
  } = opts;

  const keys = !key ? [] : Array.isArray(key) ? key : [key];
  const undo = optimistic ? await Promise.all(keys.map((k) => applyNow(k, optimistic))) : [];

  let failure: string | null = null;
  let data: D | null = null;
  try {
    const res = await request();
    if (res.error) failure = describeDbError(res.error, await explainDbError(res.error));
    else if (expectData && isEmptyResult(res.data)) failure = SILENT_BLOCK_MESSAGE;
    else data = res.data;
  } catch (e) {
    failure = describeDbError(e);
  }

  if (failure !== null) {
    await Promise.all(undo.map((putBack) => putBack()));
    if (toastOnError) toast.error(`${errorMsg}: ${failure}`);
    keys.forEach((k) => void swrMutate(k));
    return { ok: false, error: failure };
  }

  if (successMsg) toast.success(successMsg);
  keys.concat(revalidateKeys).forEach((k) => void swrMutate(k));
  return { ok: true, data };
}
