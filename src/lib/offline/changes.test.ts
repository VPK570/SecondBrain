// @vitest-environment node
import { describe, expect, it } from "vitest";
import { add, checkInId, edit, mustWaitFor, remove, squash, withChanges, type Change, type NewChange } from "./changes";

const U = "u1";
/** The changes as if they were made one after the other. */
const made = (...changes: NewChange[]): Change[] => changes.map((change, i) => ({ ...change, id: `c${i}`, at: 1_000 + i }));
const task = (id: string, more: object = {}) => ({ id, title: id, status: "todo", project_id: null as string | null, ...more });

describe("joining the changes of one row", () => {
  it("sends the last value of each column, once", () => {
    const [change, ...rest] = squash(
      made(edit(U, "tasks", "a", { title: "One", priority: "low" }), edit(U, "tasks", "b", {}), edit(U, "tasks", "a", { title: "Two" }))
    ).filter(({ rowId }) => rowId === "a");
    expect(rest).toEqual([]);
    expect(change).toMatchObject({ kind: "edit", values: { title: "Two", priority: "low" }, ids: ["c0", "c2"] });
  });

  it("adds a row the way it looks after it was edited", () => {
    expect(squash(made(add(U, "tasks", "a", { title: "One" }), edit(U, "tasks", "a", { status: "done" })))).toMatchObject([
      { kind: "add", values: { title: "One", status: "done" } },
    ]);
  });

  it("still deletes a row that was added here, because an earlier try may have got through", () => {
    expect(squash(made(add(U, "tasks", "a", { title: "One" }), remove(U, "tasks", "a")))).toMatchObject([
      { kind: "remove", values: {}, cameToNothing: true },
    ]);
    expect(squash(made(remove(U, "tasks", "a")))[0].cameToNothing).toBeFalsy();
  });

  it("ticks a habit again after the tick was taken away", () => {
    const row = checkInId("h", "2026-12-28");
    const tick = add(U, "habit_logs", row, { count: 1 });
    expect(squash(made(tick, remove(U, "habit_logs", row), tick))).toMatchObject([{ kind: "add", values: { count: 1 } }]);
  });

  it("puts parents first and deletions last, whatever came first", () => {
    const order = squash(
      made(
        remove(U, "habits", "old"),
        remove(U, "habit_logs", "old:day"),
        edit(U, "inbox_items", "i", { converted_task_id: "t" }),
        add(U, "tasks", "t", { project_id: "p" }),
        add(U, "projects", "p", { title: "New" })
      )
    ).map(({ kind, table }) => `${kind} ${table}`);
    expect(order).toEqual(["add projects", "add tasks", "edit inbox_items", "remove habit_logs", "remove habits"]);
  });

  it("stops a timer for certain once its times were set by hand", () => {
    const stop: NewChange = { ...edit(U, "focus_sessions", "f", { ended_at: "x" }), onlyRunning: true };
    expect(squash(made(stop, stop))[0].onlyRunning).toBe(true);
    expect(squash(made(stop, edit(U, "focus_sessions", "f", { ended_at: "y" })))[0].onlyRunning).toBeFalsy();
  });
});

describe("what has to wait behind a waiting change", () => {
  const waiting = made(add(U, "projects", "p", { title: "New" }), edit(U, "tasks", "a", { project_id: "q" }));

  it("is the same row, a row in one that isn't there yet, and removing a row that is used", () => {
    expect(mustWaitFor(waiting, [edit(U, "tasks", "a", { title: "x" })])).toBe(true);
    expect(mustWaitFor(waiting, [add(U, "tasks", "new", { project_id: "p" })])).toBe(true);
    expect(mustWaitFor(waiting, [remove(U, "projects", "q")])).toBe(true);
  });

  it("is nothing else", () => {
    expect(mustWaitFor(waiting, [edit(U, "tasks", "b", { title: "constructor", project_id: "q" })])).toBe(false);
    expect(mustWaitFor([], [edit(U, "tasks", "a", {})])).toBe(false);
  });
});

describe("a list with waiting changes", () => {
  const rows = [task("a"), task("b")];

  it("is the same array when nothing in it changed", () => {
    expect(withChanges("tasks:u1", rows, [])).toBe(rows);
    expect(withChanges("tasks:u1", rows, made(edit("u2", "tasks", "a", { title: "x" }), edit(U, "notes", "a", {})))).toBe(rows);
    expect(withChanges("calendarEvents:u1:2026-12-28:1", rows, made(edit(U, "tasks", "a", {})))).toBe(rows);
  });

  it("shows what was added, changed and removed", () => {
    const list = withChanges(
      "tasks:u1",
      rows,
      made(add(U, "tasks", "c", { title: "New" }), edit(U, "tasks", "a", { status: "done" }), remove(U, "tasks", "b"))
    );
    expect(list).toMatchObject([{ id: "c", title: "New", status: "todo", checklist: [] }, { id: "a", status: "done" }]);
    expect(rows[0].status).toBe("todo");
  });

  it("stays the same when the changes are in it already", () => {
    const changes = made(add(U, "tasks", "c", { title: "New" }), edit(U, "tasks", "a", { status: "done" }), remove(U, "tasks", "b"));
    const once = withChanges("tasks:u1", rows, changes);
    expect(withChanges("tasks:u1", once, changes)).toEqual(once);
  });

  it("moves a task between projects, also into one that was made offline", () => {
    const saved: Record<string, unknown[]> = {
      "tasks:u1": [task("a", { project_id: "p", projects: { id: "p", title: "Old" } })],
      "projects:u1": [{ id: "p", title: "Old" }],
    };
    const changes = made(add(U, "projects", "n", { title: "New" }), edit(U, "tasks", "a", { project_id: "n" }));
    const show = (key: string, list: unknown[]) => withChanges(key, list, changes, (other) => saved[other]);
    expect(show("tasks:u1", saved["tasks:u1"])).toMatchObject([{ projects: { id: "n", title: "New" } }]);
    expect(show("projectTasks:u1:p", saved["tasks:u1"])).toEqual([]);
    expect(show("projectTasks:u1:n", [])).toMatchObject([{ id: "a", title: "a", project_id: "n" }]);
  });

  it("finds a check-in by its habit and day", () => {
    const log = { id: "l", habit_id: "h", logged_date: "2026-12-28", count: 1 };
    const row = checkInId("h", "2026-12-28");
    expect(withChanges("habitLogs:u1", [log], made(add(U, "habit_logs", row, { habit_id: "h", logged_date: "2026-12-28", count: 2 })))).toMatchObject([
      { id: "l", count: 2 },
    ]);
    expect(withChanges("habitLogs:u1", [log], made(remove(U, "habit_logs", row)))).toEqual([]);
  });

  it("has one running timer: a new one ends the one before", () => {
    const old = { id: "f1", task_id: "a", title: "a", started_at: "2026-12-28T10:00:00Z", ended_at: null };
    const next = { task_id: "b", title: "b", started_at: "2026-12-28T10:30:00Z" };
    expect(withChanges("focus_sessions:u1", [old], made(add(U, "focus_sessions", "f2", next)))).toMatchObject([
      { id: "f2", ended_at: null },
      { id: "f1", ended_at: "2026-12-28T10:30:00Z" },
    ]);
  });

  it("doesn't stop a timer again that another device stopped", () => {
    const stopped = { id: "f1", started_at: "2026-12-28T10:00:00Z", ended_at: "2026-12-28T10:20:00Z" };
    const stop: NewChange = { ...edit(U, "focus_sessions", "f1", { ended_at: "2026-12-28T11:00:00Z" }), onlyRunning: true };
    expect(withChanges("focus_sessions:u1", [stopped], made(stop))).toEqual([stopped]);
  });
});
