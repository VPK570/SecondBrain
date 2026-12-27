import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "./queries";

type Query = { op: string; body?: Record<string, unknown>; ids: string[] };
const db = vi.hoisted(() => ({ queries: [] as Query[], refuse: [] as string[], fail: false }));

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn(async () => new Response("{}")) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => {
      const q: Query = { op: "select", ids: [] };
      const run = () => {
        db.queries.push(q);
        if (db.fail) return { data: null, error: { message: "no" } };
        if (q.op === "select") return { data: [], error: null };
        if (q.op === "insert") return { data: { ...q.body, id: "next" }, error: null };
        return { data: q.ids.filter((id) => db.refuse.indexOf(id) === -1).map((id) => ({ id })), error: null };
      };
      const chain = {
        select: () => chain,
        neq: () => chain,
        eq: (column: string, value: string) => (column === "id" && (q.ids = [value]), chain),
        in: (_: string, ids: string[]) => ((q.ids = ids), chain),
        update: (body: Record<string, unknown>) => ((q.op = "update"), (q.body = body), chain),
        insert: (body: Record<string, unknown>) => ((q.op = "insert"), (q.body = body), chain),
        delete: () => ((q.op = "delete"), chain),
        single: () => Promise.resolve(run()),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve(run()).then(resolve),
      };
      return chain;
    },
  }),
}));

import { deleteTasks, finishTasks, moveTasks } from "./taskBulk";
import { planDay } from "./taskWhen";
import { __resetToasts, getToasts } from "./toast";

const task = (id: string, fields: Partial<Task> = {}) =>
  ({ id, title: id, status: "todo", due_date: null, project_id: null, ...fields }) as Task;
const writes = () => db.queries.filter((q) => q.op !== "select");
const lastToast = () => getToasts()[getToasts().length - 1];

beforeEach(() => {
  db.queries = [];
  db.refuse = [];
  db.fail = false;
  __resetToasts();
});

describe("several tasks at once", () => {
  it("finishes the open ones together, and one Undo puts each back as it was", async () => {
    const list = [task("a"), task("b", { status: "in_progress" }), task("c", { status: "done" }), task("d", { recurrence_rule: "daily" })];
    expect(await finishTasks("u", list)).toBe(true);
    expect(writes()[0]).toMatchObject({ op: "update", ids: ["a", "b", "d"], body: { status: "done", completed_at: expect.any(String) } });
    expect(writes()[1]).toMatchObject({ op: "insert", body: { title: "d", recurrence_parent_id: "d" } });
    expect(lastToast().message).toBe("3 tasks done");

    lastToast().action!.run();
    await vi.waitFor(() => expect(writes()).toHaveLength(5));
    expect(writes().slice(2)).toEqual([
      { op: "update", ids: ["a", "d"], body: { status: "todo", completed_at: null } },
      { op: "update", ids: ["b"], body: { status: "in_progress", completed_at: null } },
      { op: "delete", ids: ["next"] },
    ]);
  });

  it("moves each by its own dates, and Undo restores only what moved", async () => {
    const list = [task("a"), task("b", { due_date: "2026-01-05", scheduled_for: "2026-01-04" })];
    await moveTasks("u", list, (t) => planDay(t, "2026-01-10"), "Moved");
    expect(writes().map((q) => [q.ids, q.body])).toEqual([
      [["a"], { scheduled_for: "2026-01-10" }],
      [["b"], { scheduled_for: "2026-01-10", due_date: "2026-01-10" }],
    ]);
    lastToast().action!.run();
    await vi.waitFor(() => expect(writes()).toHaveLength(4));
    expect(writes().slice(2).map((q) => [q.ids, q.body])).toEqual([
      [["a"], { scheduled_for: null }],
      [["b"], { scheduled_for: "2026-01-04", due_date: "2026-01-05" }],
    ]);
  });

  it("splits long lists into requests of 100", async () => {
    await deleteTasks("u", Array.from({ length: 250 }, (_, i) => task(`t${i}`)));
    expect(writes().map((q) => q.ids.length)).toEqual([100, 100, 50]);
    expect(lastToast().message).toBe("250 tasks deleted");
  });

  it("says so when some or all were refused, without offering Undo", async () => {
    db.refuse = ["b"];
    expect(await finishTasks("u", [task("a"), task("b")])).toBe(false);
    expect(lastToast()).toMatchObject({ kind: "error", message: expect.stringContaining("1 of 2 were not changed") });
    db.refuse = ["a", "b"];
    expect(await moveTasks("u", [task("a"), task("b")], () => ({ project_id: "p" }), "Moved")).toBe(false);
    expect(getToasts().every((t) => t.kind === "error" && !t.action)).toBe(true);
  });
});
