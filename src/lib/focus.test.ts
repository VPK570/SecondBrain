import { beforeEach, describe, expect, it, vi } from "vitest";

/** A stand-in for the focus_sessions table, with its "one running timer" rule. */
const db = vi.hoisted(() => {
  type Row = Record<string, unknown> & { id: string; ended_at: string | null };
  const state = { rows: [] as Row[], calls: [] as string[], beforeInsert: null as (() => void) | null, down: false };

  function query() {
    let action: "select" | "insert" | "update" = "select";
    let value: Row | null = null;
    const filters: ((row: Row) => boolean)[] = [];
    const run = () => {
      state.calls.push(action);
      if (state.down) return { data: null, error: { message: "TypeError: Failed to fetch" } };
      if (action === "insert") {
        state.beforeInsert?.();
        state.beforeInsert = null;
        if (state.rows.some((row) => row.ended_at === null)) {
          return { data: null, error: { message: "duplicate key value", code: "23505" } };
        }
        state.rows.push({ ...value! });
        return { data: [{ ...value! }], error: null };
      }
      const hit = state.rows.filter((row) => filters.every((f) => f(row)));
      if (action === "update") hit.forEach((row) => Object.assign(row, value));
      return { data: hit.map((row) => ({ ...row })), error: null };
    };
    const q = {
      select: () => q,
      insert: (row: Row) => ((action = "insert"), (value = row), q),
      update: (patch: Row) => ((action = "update"), (value = patch), q),
      eq: (column: string, wanted: unknown) => (filters.push((row) => row[column] === wanted), q),
      is: (column: string, wanted: unknown) => (filters.push((row) => row[column] === wanted), q),
      then: (resolve: (result: unknown) => unknown) => Promise.resolve().then(run).then(resolve),
    };
    return q;
  }
  return { state, client: { from: () => query(), auth: { getSession: async () => ({ data: { session: {} }, error: null }) } } };
});
vi.mock("@/lib/supabase/client", () => ({ createClient: () => db.client }));
vi.mock("swr", () => ({ default: vi.fn(), mutate: vi.fn(async () => undefined) }));

import { focusEnd, focusMinutes, MAX_FOCUS_MINUTES, runningFocus, startFocus, stopFocus } from "./focus";
import { getToasts, __resetToasts } from "./toast";

const NOW = new Date("2026-06-10T10:00:00.000Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const row = (id: string, task_id: string, started_at: string, ended_at: string | null = null) => ({
  id,
  user_id: "u",
  task_id,
  title: `Task ${task_id}`,
  started_at,
  ended_at,
});
const messages = () => getToasts().map((t) => t.message);
const running = () => db.state.rows.filter((r) => r.ended_at === null).map((r) => r.task_id);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  Object.assign(db.state, { rows: [], calls: [], beforeInsert: null, down: false });
  __resetToasts();
});

describe("focusEnd", () => {
  it("ends now", () => {
    expect(focusEnd(ago(25), NOW)).toEqual({ endedAt: NOW.toISOString(), forgotten: false });
  });

  it("does not count a night: a forgotten timer ends at the limit", () => {
    const start = ago(14 * 60);
    const { endedAt, forgotten } = focusEnd(start, NOW);
    expect(forgotten).toBe(true);
    expect(new Date(endedAt).getTime() - new Date(start).getTime()).toBe(MAX_FOCUS_MINUTES * 60_000);
    expect(focusEnd(ago(MAX_FOCUS_MINUTES), NOW).forgotten).toBe(false);
  });

  it("never ends before it began, even when this device's clock is behind", () => {
    const start = ago(-3);
    expect(focusEnd(start, NOW)).toEqual({ endedAt: start, forgotten: false });
  });
});

describe("focusMinutes", () => {
  it("measures finished, running and forgotten sessions", () => {
    expect(focusMinutes({ started_at: ago(60), ended_at: ago(15) }, NOW)).toBe(45);
    expect(focusMinutes({ started_at: ago(12), ended_at: null }, NOW)).toBe(12);
    expect(focusMinutes({ started_at: ago(14 * 60), ended_at: null }, NOW)).toBe(MAX_FOCUS_MINUTES);
    expect(focusMinutes({ started_at: ago(14 * 60), ended_at: ago(0) }, NOW)).toBe(MAX_FOCUS_MINUTES);
  });
});

it("finds the running session", () => {
  const sessions = [row("1", "a", ago(60), ago(30)), row("2", "b", ago(10))];
  expect(runningFocus(sessions)?.id).toBe("2");
  expect(runningFocus(sessions.slice(0, 1))).toBeNull();
});

describe("startFocus", () => {
  it("stops the timer that is running and starts the new one", async () => {
    db.state.rows = [row("1", "a", ago(20))];
    const session = await startFocus("u", { id: "b", title: "Task b" });
    expect(session).toMatchObject({ task_id: "b", title: "Task b", started_at: NOW.toISOString(), ended_at: null });
    expect(db.state.rows[0].ended_at).toBe(NOW.toISOString());
    expect(running()).toEqual(["b"]);
    expect(messages()).toEqual([]);
  });

  it("joins the timer another device started for the same task", async () => {
    db.state.rows = [row("1", "a", ago(20))];
    expect(await startFocus("u", { id: "a", title: "Task a" })).toMatchObject({ id: "1", started_at: ago(20) });
    expect(db.state.rows).toHaveLength(1);
  });

  it("copes with another device starting one at the same moment", async () => {
    db.state.beforeInsert = () => db.state.rows.push(row("phone", "c", ago(0)));
    expect(await startFocus("u", { id: "a", title: "Task a" })).toMatchObject({ task_id: "a" });
    expect(running()).toEqual(["a"]);
    expect(messages()).toEqual([]);
  });

  it("says so when the timer it stops was forgotten", async () => {
    db.state.rows = [row("1", "a", ago(14 * 60))];
    await startFocus("u", { id: "a", title: "Task a" });
    expect(focusMinutes(db.state.rows[0] as never, NOW)).toBe(MAX_FOCUS_MINUTES);
    expect(running()).toEqual(["a"]);
    expect(messages()).toEqual(["The timer for Task a was left running, so it counts as 4 hours."]);
  });

  it("returns null with a message when offline", async () => {
    db.state.down = true;
    expect(await startFocus("u", { id: "a", title: "Task a" })).toBeNull();
    expect(messages()[0]).toMatch(/^Couldn't start the timer: You're offline/);
  });
});

describe("stopFocus", () => {
  it("stops a timer", async () => {
    db.state.rows = [row("1", "a", ago(20))];
    expect(await stopFocus("u", row("1", "a", ago(20)))).toBe(true);
    expect(db.state.rows[0].ended_at).toBe(NOW.toISOString());
  });

  it("keeps the end another device already saved, and says nothing", async () => {
    db.state.rows = [row("1", "a", ago(14 * 60), ago(13 * 60))];
    expect(await stopFocus("u", row("1", "a", ago(14 * 60)))).toBe(true);
    expect(db.state.rows[0].ended_at).toBe(ago(13 * 60));
    expect(messages()).toEqual([]);
  });

  it("caps a forgotten timer and says so", async () => {
    db.state.rows = [row("1", "a", ago(14 * 60))];
    expect(await stopFocus("u", row("1", "a", ago(14 * 60)))).toBe(true);
    expect(db.state.rows[0].ended_at).toBe(ago(10 * 60));
    expect(messages()[0]).toContain("left running");
  });

  it("waits for a start that is still being saved", async () => {
    const starting = startFocus("u", { id: "a", title: "Task a" });
    // The new session is on screen before it is saved, so Stop can be pressed right away.
    const id = await vi.waitFor(() => (db.state.rows[0]?.id as string) ?? Promise.reject(new Error("not yet")));
    const stopping = stopFocus("u", { ...row(id, "a", NOW.toISOString()) });
    await starting;
    expect(await stopping).toBe(true);
    expect(running()).toEqual([]);
  });

  it("reports a session that is gone", async () => {
    expect(await stopFocus("u", row("x", "a", ago(5)))).toBe(false);
    expect(messages()[0]).toMatch(/^Couldn't stop the timer/);
  });
});
