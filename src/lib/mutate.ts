import { mutate as swrMutate } from "swr";
import { toast } from "@/lib/toast";

/** Shape of any awaited Supabase query builder result. */
export interface DbResult<D = unknown> {
  data: D | null;
  error: { message: string } | null;
}

export interface MutationOptions<T, D> {
  /** SWR cache key to update optimistically and revalidate afterwards. */
  key?: string | null;
  /** Additional keys to revalidate after success (no optimistic update). */
  revalidateKeys?: string[];
  /** Pure function applied to the cached value before the request runs. */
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

  let snapshot: T | undefined;
  let applied = false;
  if (key && optimistic) {
    await swrMutate<T>(
      key,
      (current) => {
        snapshot = current;
        applied = true;
        return optimistic(current);
      },
      { revalidate: false }
    );
  }

  let failure: string | null = null;
  let data: D | null = null;
  try {
    const res = await request();
    if (res.error) failure = res.error.message;
    else if (expectData && isEmptyResult(res.data)) failure = SILENT_BLOCK_MESSAGE;
    else data = res.data;
  } catch (e) {
    failure = e instanceof Error ? e.message : String(e);
  }

  if (failure !== null) {
    if (key && applied) await swrMutate<T>(key, snapshot, { revalidate: false });
    if (toastOnError) toast.error(`${errorMsg}: ${failure}`);
    if (key) void swrMutate(key);
    return { ok: false, error: failure };
  }

  if (successMsg) toast.success(successMsg);
  if (key) void swrMutate(key);
  for (const k of revalidateKeys) void swrMutate(k);
  return { ok: true, data };
}
