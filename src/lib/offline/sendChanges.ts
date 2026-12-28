"use client";

// Sends the changes that waited for a connection, one row at a time, and then
// does what normally follows a change: the calendar and the next repeat.
import { mutate } from "swr";
import type { DbError } from "@/lib/dbError";
import { sendTimer, type FocusSession } from "@/lib/focus";
import type { DbResult } from "@/lib/mutate";
import type { Task } from "@/lib/queries";
import { readSavedRows, savedKeys, writeSavedRows } from "@/lib/savedRows";
import { explainDbError, sessionProblem } from "@/lib/sessionProblem";
import { createClient } from "@/lib/supabase/client";
import { needsCalendarSync, removeCalendarEvent, spawnNextOccurrence, syncCalendar } from "@/lib/taskActions";
import { showToast } from "@/lib/toast";
import { listsOf, nameOf, squash, withChanges, type Change, type RowChange, type Values } from "./changes";
import { dropChanges, readChanges, waitingChanges } from "./outbox";

const supabase = createClient();

type Rows = DbResult<Values[]>;

type Outcome =
  | { kind: "sent"; row?: Values }
  /** No connection, or signed out. Nothing else will work now either. */
  | { kind: "stop" }
  /** The server has a problem with this one. It may pass. */
  | { kind: "later" }
  /** The database will never take it. */
  | { kind: "refused"; reason: string };

/** Bad values, broken rules, no permission, or a rule of our own (P0001). Sending it again can't help. */
const REFUSED = /^(22|23|42501|P0001)/;
const TAKEN = "23505";
const NO_PARENT = "23503";

function request(change: RowChange): PromiseLike<Rows> {
  const { table, rowId, kind, values, userId } = change;
  const rows = supabase.from(table);
  if (table === "habit_logs") {
    const [habitId, day] = rowId.split(":");
    return kind === "remove"
      ? rows.delete().eq("habit_id", habitId).eq("logged_date", day).select("id")
      : rows.upsert({ ...values, user_id: userId }, { onConflict: "habit_id,logged_date" }).select("id");
  }
  if (table === "session_topics") return rows.upsert(values, { onConflict: "session_id,topic_id" }).select("session_id");
  if (kind === "remove") return rows.delete().eq("id", rowId).select("*");
  if (kind === "edit") {
    const update = rows.update(values).eq("id", rowId);
    return (change.onlyRunning ? update.is("ended_at", null) : update).select("*");
  }
  if (table === "focus_sessions" && !values.ended_at) {
    return sendTimer(userId, { ...(values as unknown as FocusSession), id: rowId }) as unknown as PromiseLike<Rows>;
  }
  // An earlier try may have got through without us hearing of it, so a row that is there already is fine.
  return rows.upsert({ ...values, id: rowId, user_id: userId }, { onConflict: "id" }).select("*");
}

async function send(change: RowChange): Promise<Outcome> {
  let answer: Rows;
  try {
    answer = await request(change);
  } catch (e) {
    answer = { data: null, error: { message: String((e as Error)?.message ?? e) } };
  }
  if (answer.error) return problem(change, answer.error);
  if (answer.data?.length) return { kind: "sent", row: answer.data[0] };
  // No rows and no error: either there is no such row any more, or nobody is signed in.
  if (await sessionProblem()) return { kind: "stop" };
  if (change.kind === "remove" || change.onlyRunning) return { kind: "sent" };
  return { kind: "refused", reason: "it was deleted on another device" };
}

async function problem(change: RowChange, error: DbError): Promise<Outcome> {
  // Another column that must be unique: the same thing was saved before under another id.
  if (error.code === TAKEN && change.kind === "add") return { kind: "sent" };
  const { kind } = await explainDbError(error);
  if (kind === "offline" || kind === "signed-out") return { kind: "stop" };
  if (kind !== "unknown" || !REFUSED.test(error.code ?? "")) return { kind: "later" };
  // Without a session everything is refused, and then the change must not be thrown away.
  if (await sessionProblem()) return { kind: "stop" };
  if (change.table === "tasks" && change.values.project_id) {
    // Its project was deleted on another device. Better a task without one than no task.
    return send({ ...change, values: { ...change.values, project_id: null } });
  }
  return {
    kind: "refused",
    reason: error.code === NO_PARENT ? "what it belongs to was deleted on another device" : error.message,
  };
}

/** What taskActions.ts does right after a change when there is a connection. */
async function follow({ table, kind, values, userId }: RowChange, row: Values | undefined) {
  if (table !== "tasks" || !row) return;
  const task = row as unknown as Task;
  if (kind === "remove") return removeCalendarEvent(task);
  if (needsCalendarSync(task, values)) syncCalendar(task);
  if (values.status === "done") await spawnNextOccurrence(userId, task);
}

/** The keys of the lists that show this row. */
function keysOf({ table, userId }: RowChange): string[] {
  return listsOf(table, userId).reduce<string[]>((keys, start) => {
    const saved = savedKeys(start).filter((key) => key === start || key.indexOf(`${start}:`) === 0);
    return keys.concat(saved.length ? saved : start);
  }, []);
}

/** Puts a sent change into the loaded and the saved lists, so nothing jumps back until they have loaded again. */
async function settle(change: RowChange, parts: Change[]) {
  await Promise.all(
    keysOf(change).map(async (key) => {
      const saved = readSavedRows(key);
      if (saved) writeSavedRows(key, withChanges(key, saved, parts, readSavedRows));
      await mutate<unknown[]>(
        key,
        (rows) => {
          const shown = rows ?? saved;
          return shown && withChanges(key, shown, parts, readSavedRows);
        },
        { revalidate: false }
      );
    })
  );
}

const rowOf = (change: RowChange) =>
  keysOf(change)
    .reduce<unknown[]>((rows, key) => rows.concat(readSavedRows(key) ?? []), [])
    .filter((row) => (row as Values).id === change.rowId)[0];

/** Sends what waits for this user. Returns how many rows were changed. Only call it in one tab at a time. */
export async function sendChanges(userId: string): Promise<number> {
  // Another tab may have added or sent some.
  await readChanges();
  const later = new Set<string>();
  const changed = new Set<string>();
  let count = 0;
  for (;;) {
    // Looked up again each time, because more can be changed in the meantime.
    const mine = waitingChanges().filter((change) => change.userId === userId);
    const next = squash(mine).filter(({ ids }) => !ids.some((id) => later.has(id)))[0];
    if (!next) break;

    const outcome = await send(next);
    if (outcome.kind === "stop") break;
    if (outcome.kind === "later") {
      next.ids.forEach((id) => later.add(id));
      continue;
    }
    keysOf(next).forEach((key) => changed.add(key));
    if (outcome.kind === "refused") {
      const name = nameOf(next, rowOf(next));
      showToast("error", `A change${name ? ` to ${name}` : ""} couldn't be saved: ${outcome.reason}`, { durationMs: 0 });
      await dropChanges(next.ids);
      continue;
    }
    await settle(next, mine.filter(({ id }) => next.ids.indexOf(id) !== -1));
    await follow(next, outcome.row);
    await dropChanges(next.ids);
    if (!next.cameToNothing) count++;
  }
  changed.forEach((key) => void mutate(key));
  return count;
}
