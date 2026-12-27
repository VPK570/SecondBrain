import { beforeEach, describe, expect, it, vi } from "vitest";

interface Query {
  table: string;
  op: string;
  body?: unknown;
  where: Record<string, unknown>;
  /** Set when the write asks for its rows back, which is how a blocked write is noticed. */
  returning: boolean;
}

const db = vi.hoisted(() => ({
  queries: [] as Query[],
  answer: (): { data: unknown; error: { message: string } | null } => ({ data: [{ id: "x" }], error: null }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: (table: string) => {
      const q: Query = { table, op: "select", where: {}, returning: false };
      const write = (op: string) => (body?: unknown) => ((q.op = op), (q.body = body), chain);
      const run = () => (db.queries.push(q), Promise.resolve(db.answer()));
      const chain = {
        insert: write("insert"),
        update: write("update"),
        upsert: write("upsert"),
        delete: write("delete"),
        select: () => ((q.returning = true), chain),
        eq: (column: string, value: unknown) => ((q.where[column] = value), chain),
        single: () => run(),
        then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => run().then(ok, bad),
      };
      return chain;
    },
  }),
}));

import { createHabit, deleteHabit, setHabitCount, updateHabit } from "./habitActions";
import type { Habit } from "./habitQueries";
import { createProject, deleteProject, updateProject } from "./projectActions";
import { __resetToasts, getToasts } from "./toast";

const habit = { id: "h1", name: "Read", target_count: 1 } as Habit;
const messages = () => getToasts().map((t) => t.message);

const WRITES: [string, () => Promise<unknown>, Partial<Query>][] = [
  ["createProject", () => createProject("me", "Biology"), { table: "projects", op: "insert", body: { title: "Biology", user_id: "me" } }],
  ["updateProject", () => updateProject("me", { id: "p1" }, { status: "paused" }), { table: "projects", op: "update", body: { status: "paused" }, where: { id: "p1" } }],
  ["deleteProject", () => deleteProject("me", { id: "p1" }), { table: "projects", op: "delete", where: { id: "p1" } }],
  [
    "createHabit",
    () => createHabit("me", { name: "Read", frequency: "daily", target_count: 2 }),
    { table: "habits", op: "insert", body: { name: "Read", frequency: "daily", target_count: 2, user_id: "me" } },
  ],
  ["updateHabit", () => updateHabit("me", habit, { archived_at: null }), { table: "habits", op: "update", body: { archived_at: null }, where: { id: "h1" } }],
  ["deleteHabit", () => deleteHabit("me", habit), { table: "habits", op: "delete", where: { id: "h1" } }],
];

beforeEach(() => {
  db.queries.length = 0;
  db.answer = () => ({ data: [{ id: "x" }], error: null });
  __resetToasts();
});

describe.each(WRITES)("%s", (_name, write, expected) => {
  it("writes only what it should, and asks for the row back", async () => {
    expect(await write()).toBeTruthy();
    expect(db.queries).toHaveLength(1);
    expect(db.queries[0]).toMatchObject({ ...expected, returning: true });
  });

  it("says so when the database quietly refuses", async () => {
    db.answer = () => ({ data: [], error: null });
    expect(await write()).toBeFalsy();
    expect(messages().join()).toContain("Couldn't");
  });
});

describe("setHabitCount", () => {
  it("keeps quick taps on one day in order", async () => {
    let finishFirst = () => {};
    const answers = [
      new Promise<{ data: unknown; error: null }>((resolve) => (finishFirst = () => resolve({ data: [{ id: "x" }], error: null }))),
      Promise.resolve({ data: [{ id: "x" }], error: null }),
    ];
    db.answer = () => answers.shift() as never;
    const first = setHabitCount("me", habit, "2026-12-27", 1);
    const second = setHabitCount("me", habit, "2026-12-27", 2);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(db.queries.map((q) => (q.body as { count: number }).count)).toEqual([1]);
    finishFirst();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(db.queries.map((q) => (q.body as { count: number }).count)).toEqual([1, 2]);
  });
});
