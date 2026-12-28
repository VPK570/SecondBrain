import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb, type Row } from "../../../tests/e2e/fake/db";

/** Stands in for IndexedDB, which happy-dom doesn't have. */
vi.mock("idb-keyval", () => {
  type Store = Map<string, unknown>;
  return {
    createStore: () => new Map(),
    entries: async (store: Store) => Array.from(store.entries()),
    values: async (store: Store) => Array.from(store.values()),
    set: async (key: string, value: unknown, store: Store) => void store.set(key, value),
    setMany: async (list: [string, unknown][], store: Store) => list.forEach(([key, value]) => store.set(key, value)),
    delMany: async (keys: string[], store: Store) => keys.forEach((key) => store.delete(key)),
    clear: async (store: Store) => store.clear(),
  };
});

const server = vi.hoisted(() => ({
  /** Decides over one request: "down" never arrives, "lost" arrives but its answer doesn't. */
  mood: (() => "up") as (method: string, table: string) => "up" | "down" | "lost" | { status: number; code: string; message: string },
  handle: null as unknown as (method: string, url: URL, headers: Record<string, string>, body: unknown) => { status: number; body: unknown },
  requests: [] as string[],
  signedIn: true,
}));

// The real client, so the requests are the ones the app really makes.
vi.mock("@/lib/supabase/client", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient("https://fake.supabase.test", "not-a-real-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    // The client asks again by itself when it reads, but that takes seconds.
    db: { retry: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const table = url.pathname.split("/").pop()!;
        const method = init?.method ?? "GET";
        const mood = server.mood(method, table);
        if (mood === "down") throw new TypeError("Failed to fetch");
        server.requests.push(`${method} ${table}`);
        if (typeof mood === "object") return new Response(JSON.stringify(mood), { status: mood.status });
        const headers: Record<string, string> = {};
        new Headers(init?.headers).forEach((value, name) => (headers[name.toLowerCase()] = value));
        const answer = server.handle(method, url, headers, init?.body ? JSON.parse(String(init.body)) : null);
        if (mood === "lost") throw new TypeError("Failed to fetch");
        return new Response(answer.body === null ? null : JSON.stringify(answer.body), { status: answer.status });
      },
    },
  });
  client.auth.getSession = (async () => ({
    data: { session: server.signedIn ? { access_token: "token", user: { id: "u1", email: "a@b.test" } } : null },
    error: null,
  })) as unknown as typeof client.auth.getSession;
  return { createClient: () => client };
});

const calendar = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch: calendar }));

import { startFocus, stopFocus, type FocusSession } from "@/lib/focus";
import { setHabitCount } from "@/lib/habitActions";
import type { Task } from "@/lib/queries";
import { readSavedRows, writeSavedRows } from "@/lib/savedRows";
import { createTask, deleteTask, finishTask, updateTask } from "@/lib/taskActions";
import { __resetToasts, getToasts } from "@/lib/toast";
import { dropChanges, waitingChanges } from "./outbox";
import { sendChanges } from "./sendChanges";

const NOW = new Date("2026-12-28T10:00:00Z");
let db: FakeDb;
const rows = (table: string) => db.tables[table];
const row = (table: string, id: string) => rows(table).find((r) => r.id === id);
const task = (id: string, more: Row = {}) =>
  ({ id, user_id: "u1", title: id, status: "todo", due_date: null, project_id: null, created_at: NOW.toISOString(), ...more }) as unknown as Task;
const goOffline = () => (server.mood = () => "down");
const goOnline = () => (server.mood = () => "up");
const messages = () => getToasts().map(({ message }) => message);

function open(tables: Record<string, unknown[]>) {
  const all = { tasks: [], projects: [], habit_logs: [], focus_sessions: [], ...tables } as Record<string, Row[]>;
  db = new FakeDb(structuredClone(all), () => NOW.toISOString());
  writeSavedRows("tasks:u1", structuredClone(all.tasks));
}

beforeEach(async () => {
  vi.stubGlobal("indexedDB", {});
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  await dropChanges(waitingChanges().map(({ id }) => id));
  __resetToasts();
  server.requests = [];
  server.signedIn = true;
  goOnline();
  server.handle = (method, url, headers, body) => db.handle({ method, url, headers, body });
  calendar.mockReset().mockImplementation(async () => new Response(JSON.stringify({ eventId: "g1" })));
});

describe("sending what waited", () => {
  it("sends several changes to a task as one, with the values it ended up with", async () => {
    open({ tasks: [task("a")] });
    goOffline();
    const renamed = await updateTask("u1", task("a"), { title: "New name" });
    expect(renamed).toMatchObject({ title: "New name" });
    await updateTask("u1", renamed!, { priority: "high" });
    expect(row("tasks", "a")).toMatchObject({ title: "a" });
    expect(messages()).toEqual([]);

    goOnline();
    expect(await sendChanges("u1")).toBe(1);
    expect(row("tasks", "a")).toMatchObject({ title: "New name", priority: "high" });
    expect(server.requests).toEqual(["PATCH tasks"]);
    expect(waitingChanges()).toEqual([]);
    expect(readSavedRows("tasks:u1")).toMatchObject([{ title: "New name", priority: "high" }]);
  });

  it("makes the next repeat and tells the calendar only then", async () => {
    const water = task("a", { due_date: "2026-12-28", recurrence_rule: "daily", google_calendar_event_id: "g0" });
    open({ tasks: [water] });
    goOffline();
    expect(await finishTask("u1", water)).toMatchObject({ status: "done" });
    expect(calendar).not.toHaveBeenCalled();

    goOnline();
    await sendChanges("u1");
    await sendChanges("u1");
    expect(rows("tasks").map(({ status }) => status)).toEqual(["done", "todo"]);
    expect(String(rows("tasks")[1].due_date)).toContain("2026-12-29");
    await vi.waitFor(() => expect(calendar).toHaveBeenCalledTimes(2));
  });

  it("makes no repeat for a task that was opened again before it was sent", async () => {
    const water = task("a", { due_date: "2026-12-28", recurrence_rule: "daily" });
    open({ tasks: [water] });
    goOffline();
    await finishTask("u1", water);
    getToasts()[0].action!.run();
    await vi.waitFor(() => expect(waitingChanges()).toHaveLength(2));
    goOnline();
    await sendChanges("u1");
    expect(rows("tasks")).toMatchObject([{ status: "todo", completed_at: null }]);
  });

  it("adds a task once, also when the answer to the first try got lost", async () => {
    open({});
    server.mood = () => "lost";
    const made = await createTask("u1", { title: "Milk" });
    expect(rows("tasks")).toHaveLength(1);
    goOffline();
    await updateTask("u1", made!, { title: "Oat milk" });
    goOnline();
    expect(await sendChanges("u1")).toBe(1);
    expect(rows("tasks")).toMatchObject([{ id: made!.id, title: "Oat milk", user_id: "u1" }]);
  });

  it("leaves nothing behind of a task that was added and deleted offline", async () => {
    open({});
    server.mood = () => "lost";
    const made = await createTask("u1", { title: "Milk" });
    goOffline();
    expect(await deleteTask("u1", made!)).toBe(true);
    goOnline();
    expect(await sendChanges("u1")).toBe(0);
    expect(rows("tasks")).toEqual([]);
  });

  it("keeps what is left when the connection goes away again", async () => {
    open({ tasks: [task("a"), task("b")] });
    goOffline();
    await updateTask("u1", task("a"), { title: "A" });
    await updateTask("u1", task("b"), { title: "B" });
    let count = 0;
    server.mood = () => (count++ ? "down" : "up");
    expect(await sendChanges("u1")).toBe(1);
    expect(waitingChanges().map(({ rowId }) => rowId)).toEqual(["b"]);
    goOnline();
    expect(await sendChanges("u1")).toBe(1);
    expect(rows("tasks").map(({ title }) => title)).toEqual(["A", "B"]);
  });

  it("finishes later what was cut off between the task and its next repeat", async () => {
    const water = task("a", { due_date: "2026-12-28", recurrence_rule: "daily" });
    open({ tasks: [water] });
    server.mood = (method) => (method === "GET" ? "down" : "up");
    await finishTask("u1", water);
    expect(rows("tasks")).toMatchObject([{ status: "done" }]);
    goOnline();
    await sendChanges("u1");
    expect(rows("tasks").map(({ status }) => status)).toEqual(["done", "todo"]);
  });

  it("sends a change that was made while it was sending", async () => {
    open({ tasks: [task("a")] });
    goOffline();
    await updateTask("u1", task("a"), { title: "One" });
    let late: Promise<unknown> | undefined;
    server.mood = () => {
      // Waits behind the first one, although there is a connection.
      late ??= updateTask("u1", task("a"), { title: "Two" });
      return "up";
    };
    await sendChanges("u1");
    await late;
    await sendChanges("u1");
    expect(row("tasks", "a")).toMatchObject({ title: "Two" });
    expect(waitingChanges()).toEqual([]);
  });

  it("only sends the changes of the user who is signed in", async () => {
    open({ tasks: [task("a")] });
    goOffline();
    await updateTask("u1", task("a"), { title: "One" });
    goOnline();
    expect(await sendChanges("u2")).toBe(0);
    expect(waitingChanges()).toHaveLength(1);
  });
});

describe("what can't be sent", () => {
  beforeEach(async () => {
    open({ tasks: [task("a"), task("b")] });
    goOffline();
    await updateTask("u1", task("a"), { title: "A", project_id: "p" });
    await updateTask("u1", task("b"), { title: "B" });
    goOnline();
  });

  it("stays on the device while nobody is signed in", async () => {
    server.signedIn = false;
    server.mood = () => ({ status: 403, code: "42501", message: "new row violates row-level security policy" });
    expect(await sendChanges("u1")).toBe(0);
    server.mood = () => "up";
    db.tables.tasks = [];
    expect(await sendChanges("u1")).toBe(0);
    expect(waitingChanges()).toHaveLength(2);
    expect(messages()).toEqual([]);
  });

  it("is told and dropped when the task was deleted on another device", async () => {
    db.tables.tasks = [task("b") as unknown as Row];
    expect(await sendChanges("u1")).toBe(1);
    expect(messages()).toEqual(["A change to A couldn't be saved: it was deleted on another device"]);
    expect(waitingChanges()).toEqual([]);
  });

  it("goes without its project when that was deleted on another device", async () => {
    let refused = false;
    server.mood = () => {
      if (refused) return "up";
      refused = true;
      return { status: 400, code: "P0001", message: "A task can only belong to a project owned by the same user" };
    };
    expect(await sendChanges("u1")).toBe(2);
    expect(row("tasks", "a")).toMatchObject({ title: "A", project_id: null });
  });

  it("waits for another try when the server has a problem, and the rest goes on", async () => {
    let first = true;
    server.mood = () => (first ? ((first = false), { status: 500, code: "XX000", message: "internal error" }) : "up");
    expect(await sendChanges("u1")).toBe(1);
    expect(waitingChanges().map(({ rowId }) => rowId)).toEqual(["a"]);
    expect(messages()).toEqual([]);
    expect(await sendChanges("u1")).toBe(1);
  });
});

describe("habits and timers", () => {
  const HABIT = "00000000-0000-4000-8000-000000000001";

  it("counts a habit once for its day, and takes a tick away", async () => {
    open({ habit_logs: [{ id: "l", habit_id: HABIT, user_id: "u1", logged_date: "2026-12-27", count: 1 }] });
    goOffline();
    await setHabitCount("u1", { id: HABIT }, "2026-12-28", 1);
    await setHabitCount("u1", { id: HABIT }, "2026-12-28", 2);
    const log = { id: "l", habit_id: HABIT, user_id: "u1", logged_date: "2026-12-27", count: 1, notes: null };
    await setHabitCount("u1", { id: HABIT }, "2026-12-27", 0, log);
    goOnline();
    expect(await sendChanges("u1")).toBe(2);
    expect(rows("habit_logs")).toMatchObject([{ logged_date: "2026-12-28", count: 2 }]);
  });

  const timer = (id: string, startedAt: string): FocusSession => ({ id, task_id: id, title: id, started_at: startedAt, ended_at: null });

  it("ends the timer that ran before the one started offline", async () => {
    open({ focus_sessions: [{ ...timer("old", "2026-12-28T09:30:00.000Z"), user_id: "u1" }] });
    goOffline();
    const mine = await startFocus("u1", { id: "a", title: "a" });
    vi.setSystemTime("2026-12-28T11:00:00Z");
    goOnline();
    await sendChanges("u1");
    expect(row("focus_sessions", "old")).toMatchObject({ ended_at: NOW.toISOString() });
    expect(row("focus_sessions", mine!.id)).toMatchObject({ title: "a", ended_at: null });
  });

  it("lets a timer go on that another device started later", async () => {
    open({});
    goOffline();
    const mine = await startFocus("u1", { id: "a", title: "a" });
    db.tables.focus_sessions = [{ ...timer("newer", "2026-12-28T10:20:00.000Z"), user_id: "u1" }];
    goOnline();
    await sendChanges("u1");
    expect(row("focus_sessions", "newer")).toMatchObject({ ended_at: null });
    expect(row("focus_sessions", mine!.id)).toMatchObject({ ended_at: "2026-12-28T10:20:00.000Z" });
  });

  it("saves a timer that was started and stopped offline, and doesn't stop one twice", async () => {
    open({ focus_sessions: [{ ...timer("old", "2026-12-28T09:30:00.000Z"), user_id: "u1", ended_at: "2026-12-28T09:40:00.000Z" }] });
    goOffline();
    const mine = await startFocus("u1", { id: "a", title: "a" });
    vi.setSystemTime("2026-12-28T10:25:00Z");
    await stopFocus("u1", mine!);
    await stopFocus("u1", timer("old", "2026-12-28T09:30:00.000Z"));
    goOnline();
    await sendChanges("u1");
    expect(row("focus_sessions", mine!.id)).toMatchObject({ started_at: NOW.toISOString(), ended_at: "2026-12-28T10:25:00.000Z" });
    expect(row("focus_sessions", "old")).toMatchObject({ ended_at: "2026-12-28T09:40:00.000Z" });
    expect(waitingChanges()).toEqual([]);
  });
});
