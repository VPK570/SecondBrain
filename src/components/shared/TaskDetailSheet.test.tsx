import { Storage } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "@/lib/queries";

const actions = vi.hoisted(() => ({
  updateTask: vi.fn(async (_user: string, task: object, patch: object): Promise<object | null> => ({ ...task, ...patch })),
  moveTask: vi.fn(async () => null),
  finishTask: vi.fn(async () => null),
  deleteTask: vi.fn(async () => true),
}));
vi.mock("@/lib/taskActions", () => actions);
vi.mock("@/lib/session", () => ({ useUser: () => ({ id: "u1", name: "Sam", email: null }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/queries", () => ({
  useProjects: () => ({ status: "ready", projects: [{ id: "p1", title: "College" }, { id: "p2", title: "Personal" }] }),
}));
vi.mock("@/lib/focus", () => ({
  useFocusSessions: () => ({ sessions: [] }),
  runningFocus: () => null,
  startFocus: vi.fn(),
  stopFocus: vi.fn(),
}));

import { TaskDetailSheet } from "./TaskDetailSheet";

vi.stubGlobal("localStorage", new Storage());
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let made = 0;
const makeTask = (fields: Partial<Task> = {}) =>
  ({ id: `t${++made}`, title: "Lab report", status: "todo", priority: "low", due_date: null, project_id: null, checklist: [], ...fields }) as Task;

let root: Root;
const onClose = vi.fn();
const show = (task: Task | null) => act(() => root.render(<TaskDetailSheet task={task} onClose={onClose} />));
const wait = (ms = 900) => act(() => vi.advanceTimersByTimeAsync(ms));
const field = <T extends HTMLElement>(label: string) =>
  Array.from(document.querySelectorAll("label")).find((l) => l.textContent!.indexOf(label) === 0)!.querySelector<T & HTMLInputElement>("input, textarea, select")!;
const button = (text: string) => Array.from(document.querySelectorAll("button")).filter((b) => b.textContent!.trim() === text);
const click = (text: string, last = false) => act(() => button(text)[last ? button(text).length - 1 : 0].click());

function change(box: HTMLInputElement, value: string) {
  const proto = box.tagName === "TEXTAREA" ? HTMLTextAreaElement : box.tagName === "SELECT" ? HTMLSelectElement : HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!.call(box, value);
    box.dispatchEvent(new Event(box.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
}
const patches = () => actions.updateTask.mock.calls.map((call) => call[2]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 30, 16, 22));
  const box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  Object.values(actions).forEach((mock) => mock.mockClear());
  onClose.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("TaskDetailSheet", () => {
  it("is closed without a task and slides away with the last one still showing", async () => {
    show(null);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    show(makeTask());
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
    show(null);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(field("Name").value).toBe("Lab report");
    await wait();
    expect(document.querySelector("label")).toBeNull();
  });

  it("keeps typing while the row refreshes, and saves it when the sheet closes", async () => {
    const task = makeTask();
    show(task);
    change(field("Name"), "Lab report 2");
    show({ ...task, priority: "high" });
    expect(field("Name").value).toBe("Lab report 2");
    show(null);
    await wait(300);
    expect(patches()).toEqual([{ title: "Lab report 2" }]);
  });

  it("keeps the text and says so when saving fails", async () => {
    actions.updateTask.mockResolvedValueOnce(null);
    const task = makeTask();
    show(task);
    change(field("Name"), "Lab report 2");
    await wait();
    expect(document.querySelector("[role=alert]")!.textContent).toContain("isn't saved yet");
    show(null);
    await wait();
    show(task);
    expect(field("Name").value).toBe("Lab report 2");
    click("Try again");
    await wait();
    expect(patches()).toEqual([{ title: "Lab report 2" }, { title: "Lab report 2" }]);
    expect(document.querySelector("[role=alert]")).toBeNull();
  });

  it("sets a time, and clearing it keeps the date", async () => {
    const task = makeTask({ due_date: "2027-01-02T00:00:00+00:00" });
    show(task);
    change(field("Time"), "17:00");
    await wait();
    const due = new Date(2027, 0, 2, 17).toISOString();
    expect(patches()).toEqual([{ due_date: due }]);
    show({ ...task, due_date: due });
    click("No time");
    await wait();
    expect(patches()[1]).toEqual({ due_date: "2027-01-02" });
  });

  it("doesn't drop the time while the date is retyped", async () => {
    show(makeTask({ due_date: new Date(2027, 0, 2, 17).toISOString() }));
    change(field("Deadline"), "");
    await wait(5000);
    expect(patches()).toEqual([]);
    change(field("Deadline"), "2027-01-05");
    await wait();
    expect(patches()).toEqual([{ due_date: new Date(2027, 0, 5, 17).toISOString() }]);
  });

  it("changes the project and plans a day", async () => {
    const task = makeTask({ project_id: "p1" });
    show(task);
    change(field("Project"), "p2");
    expect(patches()).toEqual([{ project_id: "p2" }]);
    click("Tomorrow");
    expect(actions.moveTask).toHaveBeenCalledWith("u1", task, { scheduled_for: "2026-12-31" }, "Planned for tomorrow");
  });

  it("keeps the repeat rule when the date of one moves", async () => {
    const task = makeTask({ recurrence_rule: "weekly:1", due_date: "2027-01-04T00:00:00+00:00" });
    show(task);
    change(field("Deadline"), "2027-01-06");
    await wait();
    expect(patches()).toEqual([{ due_date: "2027-01-06" }]);
    show({ ...task, due_date: "2027-01-06" });
    expect(field("Repeat").value).toBe("weekly:1");
  });

  it("adds a step that was typed but not entered when the sheet closes", async () => {
    show(makeTask());
    change(document.querySelector<HTMLInputElement>("[aria-label='Add a step']")!, "Print it");
    show(null);
    // The sheet slides away first, then the step gets its moment before saving.
    await wait(300);
    await wait();
    expect(patches()).toEqual([{ checklist: [{ id: expect.any(String), text: "Print it", done: false }] }]);
  });

  it("finishes with what was just typed, and asks before deleting", async () => {
    const task = makeTask();
    show(task);
    change(field("Name"), "Lab report 2");
    click("Done");
    expect(onClose).toHaveBeenCalled();
    expect(actions.finishTask).toHaveBeenCalledWith("u1", expect.objectContaining({ id: task.id, title: "Lab report 2" }));
    click("Delete");
    expect(actions.deleteTask).not.toHaveBeenCalled();
    click("Delete", true);
    await wait();
    expect(actions.deleteTask).toHaveBeenCalledTimes(1);
  });
});
