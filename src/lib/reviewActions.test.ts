import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "./queries";

const actions = vi.hoisted(() => ({ createTask: vi.fn(), deleteTask: vi.fn(), updateTask: vi.fn() }));
vi.mock("@/lib/taskActions", () => actions);

import { acceptTask, dropTask, reviewQueue, taskFields } from "./reviewActions";
import { __resetToasts, getToasts } from "./toast";

const task = (id: string, more: Partial<Task> = {}): Task => ({
  id,
  title: id,
  status: "todo",
  due_date: null,
  project_id: null,
  is_unsure: true,
  ...more,
});
const undo = () => getToasts()[getToasts().length - 1].action!.run();

beforeEach(() => {
  vi.clearAllMocks();
  __resetToasts();
  actions.updateTask.mockImplementation(async (_u: string, t: Task, patch: object) => ({ ...t, ...patch }));
  actions.deleteTask.mockResolvedValue(true);
});

it("goes through unsure open tasks, oldest first, skipped ones last", () => {
  const tasks = [
    task("c", { created_at: "2026-12-03" }),
    task("a", { created_at: "2026-12-01" }),
    task("b", { created_at: "2026-12-02" }),
    task("sure", { is_unsure: false }),
    task("done", { status: "done" }),
  ];
  expect(reviewQueue(tasks).map((t) => t.id)).toEqual(["a", "b", "c"]);
  expect(reviewQueue(tasks, ["a"]).map((t) => t.id)).toEqual(["b", "c", "a"]);
  expect(reviewQueue(tasks, ["a", "b", "c"]).map((t) => t.id)).toEqual(["a", "b", "c"]);
});

describe("choices", () => {
  it("undoes changes back to the old values and to unsure", async () => {
    const before = task("a", { due_date: "2026-12-30T00:00:00+00:00", project_id: "p1" });
    await acceptTask("u", before, { title: "New", due_date: null });
    expect(actions.updateTask).toHaveBeenLastCalledWith("u", before, { title: "New", due_date: null, is_unsure: false });
    undo();
    expect(actions.updateTask).toHaveBeenLastCalledWith("u", expect.objectContaining({ title: "New" }), {
      title: "a",
      due_date: "2026-12-30T00:00:00+00:00",
      is_unsure: true,
    });
  });

  it("makes a dropped task again with what it had", async () => {
    const before = task("a", { priority: "high", estimated_minutes: null, checklist: [], projects: null });
    await dropTask("u", before);
    undo();
    expect(actions.createTask).toHaveBeenCalledWith("u", {
      title: "a",
      status: "todo",
      priority: "high",
      checklist: [],
      is_unsure: true,
    });
    expect(taskFields(before)).not.toHaveProperty("id");
  });

  it("shows no Undo when nothing was saved", async () => {
    actions.updateTask.mockResolvedValue(null);
    actions.deleteTask.mockResolvedValue(false);
    expect(await acceptTask("u", task("a"))).toBe(false);
    expect(await dropTask("u", task("a"))).toBe(false);
    expect(getToasts()).toEqual([]);
  });
});
