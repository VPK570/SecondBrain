import { GRANTS_MIGRATION, OFFLINE, SIGNED_OUT, toLoadError, type LoadError } from "@/lib/dbError";
import { readSessionResult } from "@/lib/sessionState";
import { createClient } from "@/lib/supabase/client";

/** Why the database may have answered as if nobody was signed in, or null when someone is. */
export async function sessionProblem(): Promise<LoadError | null> {
  try {
    const { data, error } = await createClient().auth.getSession();
    const check = readSessionResult(data.session, error);
    if (check.kind === "user") return null;
    return check.kind === "none" ? SIGNED_OUT : OFFLINE;
  } catch {
    return OFFLINE;
  }
}

/** `toLoadError`, but a signed-out visitor who is refused a table isn't told to change the database. */
export async function explainDbError(error: unknown): Promise<LoadError> {
  const problem = toLoadError(error);
  return problem.migration === GRANTS_MIGRATION ? ((await sessionProblem()) ?? problem) : problem;
}
