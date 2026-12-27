import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "./queries";

type Query = { op: "select" | "update" | "insert" | "delete"; body?: Record<string, unknown>; id?: string };

const db = vi.hoisted(() => ({
  queries: [] as Query[],
  /** Open tasks already in the series, for the repeat check. */
  series: [] as { id: string; due_date: string | null }[],
  answer: null as ((q: Query) => { data: unknown; error: { message: string } | null }) | null,
}));
const apiFetch = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", () => ({ apiFetch }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => {
      const q: Query = { op: "select" };
      const run = () => {
        db.queries.push(q);
        if (db.answer) return db.answer(q);
        if (q.op === "select") return { data: db.series, error: null };
        if (q.op === "insert") return { data: { id: "next", ...q.body }, error: null };
        return { data: [{ id: q.id }], error: null };
      };
      const chain = {
        select: () => chain,
        neq: () => chain,
        eq: (column: string, value: string) => {
          if (column === "id") q.id = value;
          return chain;
        },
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

import { deleteTask, finishTask, moveTask, normalizePatch, snoozeTask, taskKeys, updateTask } from "./taskActions";
import { __resetToasts, getToasts } from "./toast";

let made = 0;
/** A new id each time, because calendar work is remembered per task. */
const makeTask = (fields: Partial<Task> = {}) =>
  ({ id: `t${++made}`, title: "Water plants", status: "todo", priority: null, due_date: null, project_id: null, ...fields }) as Task;
const writes = () => db.queries.filter((q) => q.op !== "select");
const lastToast = () => getToasts()[getToasts().length - 1];
const undo = () => lastToast().action!.run();
const calendarBodies = () => apiFetch.mock.calls.map(([, init]) => JSON.parse(init.body as string));

beforeEach(() => {
  db.queries.length = 0;
  db.series = [];
  db.answer = null;
  __resetToasts();
  apiFetch.mockReset();
  apiFetch.mockImplementation(async () => new Response(JSON.stringify({ eventId: "g1" })));
});

describe("normalizePatch", () => {
  it("stamps completed_at when completing", () => {
    const p = normalizePatch({ status: "todo" }, { status: "done" });
    expect(p.completed_at).toEqual(expect.any(String));
  });

  it("clears completed_at when reopening", () => {
    expect(normalizePatch({ status: "done" }, { status: "todo" })).toEqual({ status: "todo", completed_at: null });
  });

  it("leaves unrelated patches alone", () => {
    expect(normalizePatch({ status: "todo" }, { title: "x" })).toEqual({ title: "x" });
  });

  it("does not override an explicit completed_at", () => {
    expect(normalizePatch({ status: "todo" }, { status: "done", completed_at: "2026-01-01" })).toEqual({
      status: "done",
      completed_at: "2026-01-01",
    });
  });
});

describe("taskKeys", () => {
  it("includes the project key when given", () => {
    expect(taskKeys("u", "p")).toEqual(["tasks:u", "projectTasks:u:p"]);
    expect(taskKeys("u")).toEqual(["tasks:u"]);
  });
});

describe("finishTask", () => {
  it("marks the task done, and Undo opens it again", async () => {
    const task = makeTask({ status: "in_progress" });
    const done = await finishTask("u", task);
    expect(done).toMatchObject({ id: task.id, status: "done", completed_at: expect.any(String) });
    expect(lastToast()).toMatchObject({ message: "Done", action: { label: "Undo" } });

    undo();
    await vi.waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]).toEqual({ op: "update", id: task.id, body: { status: "in_progress", completed_at: null } });
  });

  it("offers no Undo when it couldn't be saved", async () => {
    db.answer = () => ({ data: null, error: { message: "no" } });
    expect(await finishTask("u", makeTask())).toBeNull();
    expect(getToasts().map((t) => t.kind)).toEqual(["error"]);
  });

  it("treats a write that changed nothing as not saved", async () => {
    db.answer = () => ({ data: [], error: null });
    expect(await finishTask("u", makeTask())).toBeNull();
  });

  it("does nothing to a task that is already done", async () => {
    const task = makeTask({ status: "done" });
    expect(await finishTask("u", task)).toBe(task);
    expect(db.queries).toEqual([]);
  });

  it("creates the next repeat, and Undo removes it after reopening the task", async () => {
    const task = makeTask({ recurrence_rule: "daily", due_date: "2026-01-15" });
    await finishTask("u", task);
    expect(writes().map((q) => q.op)).toEqual(["update", "insert"]);
    expect(writes()[1].body).toMatchObject({ title: "Water plants", status: "todo", recurrence_parent_id: task.id, user_id: "u" });
    expect(lastToast().message).toMatch(/^Done\. Next one: /);

    undo();
    await vi.waitFor(() => expect(writes()).toHaveLength(4));
    expect(writes()[2]).toMatchObject({ op: "update", id: task.id, body: { status: "todo", completed_at: null } });
    expect(writes()[3]).toMatchObject({ op: "delete", id: writes()[1].body!.id });
  });

  it("keeps the next repeat when reopening fails, so the series isn't lost", async () => {
    await finishTask("u", makeTask({ recurrence_rule: "daily", due_date: "2026-01-15" }));
    db.answer = () => ({ data: null, error: { message: "no" } });
    undo();
    await vi.waitFor(() => expect(lastToast().kind).toBe("error"));
    expect(writes().filter((q) => q.op === "delete")).toEqual([]);
  });

  it("does not create a repeat that already exists", async () => {
    const task = makeTask({ recurrence_rule: "daily", due_date: "2099-01-15" });
    db.series = [{ id: "n", due_date: "2099-01-16T00:00:00+00:00" }];
    await finishTask("u", task);
    expect(writes().map((q) => q.op)).toEqual(["update"]);
  });

  it("removes the Google event and Undo makes a new one, in that order", async () => {
    const task = makeTask({ due_date: "2026-01-15", google_calendar_event_id: "g0" });
    apiFetch.mockImplementationOnce(async () => new Response(JSON.stringify({ eventId: null })));
    await finishTask("u", task);
    undo();
    await vi.waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
    expect(calendarBodies()).toMatchObject([
      { status: "done", eventId: "g0" },
      { status: "todo", eventId: null },
    ]);
  });
});

describe("snoozeTask and moveTask", () => {
  it("snoozes, and Undo restores what was there", async () => {
    const task = makeTask({ snoozed_until: null });
    const until = "2026-01-16T03:30:00.000Z";
    expect(await snoozeTask("u", task, until)).toMatchObject({ snoozed_until: until });
    expect(lastToast().message).toMatch(/^Snoozed until /);
    undo();
    await vi.waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map((q) => q.body)).toEqual([{ snoozed_until: until }, { snoozed_until: null }]);
  });

  it("moves, and Undo restores only the dates that moved", async () => {
    const task = makeTask({ due_date: "2026-01-15T00:00:00+00:00", scheduled_for: "2026-01-14" });
    await moveTask("u", task, { scheduled_for: "2026-01-16" }, "Moved to tomorrow");
    expect(lastToast().message).toBe("Moved to tomorrow");
    undo();
    await vi.waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map((q) => q.body)).toEqual([{ scheduled_for: "2026-01-16" }, { scheduled_for: "2026-01-14" }]);
  });
});

describe("updateTask and deleteTask", () => {
  it("says when the next repeat is", async () => {
    await updateTask("u", makeTask({ recurrence_rule: "daily", due_date: "2099-01-15" }), { status: "done" });
    expect(getToasts().map((t) => t.message)).toEqual(["Next one: Fri, Jan 16"]);
  });

  it("clears the Google event of a deleted task", async () => {
    expect(await deleteTask("u", makeTask({ google_calendar_event_id: "g0" }))).toBe(true);
    await vi.waitFor(() => expect(calendarBodies()).toMatchObject([{ status: "done", eventId: "g0" }]));
  });

  it("leaves the calendar alone for a task that was never on it", async () => {
    await deleteTask("u", makeTask());
    await Promise.resolve();
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
