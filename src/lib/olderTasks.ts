import { daysAgo } from "@/lib/dates";
import { HISTORY_DAYS, type Task } from "@/lib/queries";
import type { LoadResult } from "@/lib/rows";
import { escapeLike } from "@/lib/search";
import { createClient } from "@/lib/supabase/client";

const LIMIT = 20;

/**
 * Finished tasks from before HISTORY_DAYS, which aren't on the device. This is
 * the opposite of the date filter in loadTasks(). Every word is a filter of its
 * own, so what was typed never becomes part of a filter's grammar.
 */
export function findOlderTasks(userId: string, query: string): PromiseLike<LoadResult<Task>> {
  const since = daysAgo(HISTORY_DAYS);
  const words = query.trim().split(/\s+/).filter(Boolean);
  const older = createClient()
    .from("tasks")
    .select("*, projects!left(id, title)")
    .eq("user_id", userId)
    .eq("status", "done")
    .or(`completed_at.lt.${since},and(completed_at.is.null,created_at.lt.${since})`);
  return words
    .reduce((filtered, word) => filtered.ilike("title", `%${escapeLike(word)}%`), older)
    .order("completed_at", { ascending: false, nullsFirst: false })
    .limit(LIMIT);
}
