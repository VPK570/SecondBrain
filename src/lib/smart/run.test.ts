import { beforeEach, describe, expect, it, vi } from "vitest";
import { __resetToasts, getToasts, toast } from "@/lib/toast";

const calls = vi.hoisted(() => ({
  createTask: vi.fn(), deleteTask: vi.fn(), finishTask: vi.fn(), moveTask: vi.fn(), snoozeTask: vi.fn(), updateTask: vi.fn(),
  finishTasks: vi.fn(), deleteTasks: vi.fn(), moveTasks: vi.fn(), tickHabit: vi.fn(),
  createNote: vi.fn(), updateNote: vi.fn(), deleteNote: vi.fn(),
  createEvent: vi.fn(), updateEvent: vi.fn(), deleteEvent: vi.fn(), capture: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/taskActions", () => calls);
vi.mock("@/lib/taskBulk", () => calls);
vi.mock("@/lib/dayActions", () => calls);
vi.mock("@/lib/notes", () => calls);
vi.mock("@/lib/calendarClient", () => calls);
vi.mock("@/lib/offline/send", () => calls);
const onlyHere = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock("@/lib/offline/outbox", () => ({ isOnlyHere: (table: string, id: string) => table === "notes" && onlyHere.ids.includes(id) }));

import { context, at, task } from "./fixtures";
import { quietly } from "./quietly";
import { keepWords, runChange, runSave, type SmartRows } from "./run";
import type { Change, NewThing } from "./types";

const rows = { ...context(), notes: [{ id: "wifi", title: "Wifi", body: "banana42", pinned: false }] } as unknown as SmartRows;
const thing = (over: Partial<NewThing>): NewThing => ({ type: "task", title: "Buy milk", details: "", due_date: null, priority: null, project_id: null, confidence: 1, ...over });
const ref = (kind: "task" | "event" | "habit" | "note", id: string, title = id) => ({ kind, id, title });
const change = (...changes: Change[]) => runChange("u", { kind: "change", changes }, rows);
const save = (...things: NewThing[]) => runSave("u", { kind: "save", things }, rows);

const undone = vi.fn();
beforeEach(() => {
  Object.values(calls).forEach((fn) => fn.mockReset().mockResolvedValue(true));
  undone.mockReset();
  onlyHere.ids = [];
  __resetToasts();
  calls.capture.mockResolvedValue({ result: "sent", undo: undone });
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

describe("quietly", () => {
  it("takes over the Undo and hides only the good news", async () => {
    toast.info("from before");
    const { value, undo } = await quietly(async () => {
      toast.undo("Done", undone);
      toast.success("Event added");
      toast.error("Something else broke");
      return 5;
    });
    expect(value).toBe(5);
    expect(getToasts().map(({ message }) => message)).toEqual(["from before", "Something else broke"]);
    undo!();
    expect(undone).toHaveBeenCalledTimes(1);
  });

  it("stops listening when the work fails", async () => {
    await expect(quietly(() => Promise.reject(new Error("no")))).rejects.toThrow("no");
    toast.success("later");
    expect(getToasts()).toHaveLength(1);
  });
});

describe("saving", () => {
  it("sends tasks through the queue that works offline", async () => {
    const done = await save(thing({ due_date: at(1, 17), recurrence_rule: "daily", estimated_minutes: 20, details: "two\nlines" }));
    expect(calls.capture).toHaveBeenCalledWith({
      kind: "task",
      userId: "u",
      fields: {
        title: "Buy milk", due_date: at(1, 17), project_id: null, recurrence_rule: "daily", estimated_minutes: 20,
        content: [{ type: "paragraph", content: "two" }, { type: "paragraph", content: "lines" }],
      },
    });
    expect(done).toMatchObject({ ok: true, title: "Buy milk", who: "task" });
    done.undo!();
    expect(undone).toHaveBeenCalled();
  });

  it("says when it waits on this device or wasn't saved at all", async () => {
    calls.capture.mockResolvedValue({ result: "queued", undo: undone });
    expect((await save(thing({}))).lines.join()).toContain("syncs when you're back online");
    calls.capture.mockResolvedValue({ result: "failed", undo: undone });
    expect(await save(thing({}))).toMatchObject({ ok: false, any: false, undo: undefined });
  });

  it("puts doubtful tasks on the review pile", async () => {
    const done = await save(thing({ confidence: 0.6 }));
    expect(calls.capture.mock.calls[0][0].fields.is_unsure).toBe(true);
    expect(done.lines.join()).toContain("Review");
  });

  it("keeps a note in the inbox when it can't be a note", async () => {
    calls.createNote.mockImplementation(async () => (toast.error("Couldn't save the note"), null));
    const done = await save(thing({ type: "idea", title: "Campus map", details: "for freshers" }));
    expect(calls.capture).toHaveBeenCalledWith({ kind: "inbox", userId: "u", body: "Idea: Campus map\nfor freshers", suggestedType: "note", source: "typed" });
    expect(done).toMatchObject({ ok: true, who: "note" });
    expect(getToasts()).toHaveLength(0);
  });

  it("keeps a note a note while offline, and says that it waits", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    calls.createNote.mockResolvedValue({ id: "n1", title: "Buy milk", body: "" });
    onlyHere.ids = ["n1"];
    const done = await save(thing({ type: "note" }));
    expect(calls.capture).not.toHaveBeenCalled();
    expect(done).toMatchObject({ ok: true });
    expect(done.lines.join()).toContain("syncs when you're back online");
    done.undo!();
    expect(calls.deleteNote).toHaveBeenCalledWith("u", expect.objectContaining({ id: "n1" }));
  });

  it("makes a task when the calendar can't be reached", async () => {
    calls.createEvent.mockResolvedValue(null);
    const done = await save(thing({ type: "event", due_date: at(1, 13), end: at(1, 14) }));
    expect(calls.capture.mock.calls[0][0]).toMatchObject({ kind: "task", fields: { due_date: at(1, 13) } });
    expect(done.lines.join()).toContain("so it's a task");
  });

  it("counts what was saved and names what wasn't", async () => {
    calls.capture.mockResolvedValueOnce({ result: "failed", undo: undone });
    const done = await save(thing({}), thing({ title: "Call mom" }));
    expect(done).toMatchObject({ ok: false, any: true, title: "1 thing saved" });
    expect(done.lines.join()).toContain("Buy milk wasn't saved");
  });

  it("keeps words as they are", async () => {
    await keepWords("u", "something odd");
    expect(calls.capture).toHaveBeenCalledWith(expect.objectContaining({ kind: "inbox", body: "something odd" }));
  });
});

describe("changing", () => {
  it("uses the helper for one, and one write for many", async () => {
    calls.finishTask.mockImplementation(async () => (toast.undo("Done", undone), {}));
    const one = await change({ action: "finish", item: ref("task", "gym", "Gym") });
    expect(one).toMatchObject({ ok: true, title: "Gym", lines: ["Done"], task: { id: "gym" } });
    one.undo!();
    expect(undone).toHaveBeenCalledTimes(1);

    const move = (id: string): Change => ({ action: "move", item: ref("task", id), to: { day: "2027-01-01", minutes: null } });
    expect(await change(move("gym"), move("mom"))).toMatchObject({ ok: true, title: "2 changes made" });
    expect(calls.moveTasks).toHaveBeenCalledTimes(1);
    expect(calls.moveTask).not.toHaveBeenCalled();
  });

  it("brings a deleted task back with what it had", async () => {
    const done = await change({ action: "delete", item: ref("task", "lab") });
    expect(calls.deleteTask).toHaveBeenCalledTimes(1);
    done.undo!();
    expect(calls.createTask).toHaveBeenCalledWith("u", expect.objectContaining({ title: "Physics lab report", estimated_minutes: 60 }));
  });

  it("does nothing to things that aren't on this device", async () => {
    const done = await change({ action: "delete", item: ref("task", "someone-elses") }, { action: "delete", item: ref("event", "nope") }, { action: "delete", item: ref("note", "nope") });
    expect(done).toMatchObject({ ok: false, any: false, title: "That didn't work" });
    ["deleteTask", "deleteTasks", "deleteEvent", "deleteNote"].forEach((name) => expect(calls[name as "deleteTask"]).not.toHaveBeenCalled());
  });

  it("never unticks a habit that is done", async () => {
    expect(await change({ action: "finish", item: ref("habit", "read") })).toMatchObject({ ok: true });
    expect(calls.tickHabit).not.toHaveBeenCalled();
    await change({ action: "finish", item: ref("habit", "meditate") });
    expect(calls.tickHabit).toHaveBeenCalledTimes(1);
  });

  it("leaves other people's events alone", async () => {
    const locked = { ...rows, events: rows.events.map((event) => ({ ...event, lock: "invited" as const })) };
    const done = await runChange("u", { kind: "change", changes: [{ action: "delete", item: ref("event", "dentist") }] }, locked);
    expect(done.ok).toBe(false);
    expect(calls.deleteEvent).not.toHaveBeenCalled();
  });

  it("renames with a way back, and saves what came along", async () => {
    calls.updateTask.mockResolvedValue(task("gym", "Leg day", null));
    const done = await runChange("u", { kind: "change", changes: [{ action: "edit", item: ref("task", "gym", "Gym"), edit: { title: "Leg day" } }], things: [thing({})] }, rows);
    expect(done.lines).toEqual(["Renamed to Leg day", "Also saved Buy milk."]);
    done.undo!();
    expect(calls.updateTask).toHaveBeenLastCalledWith("u", expect.anything(), { title: "Gym" });
    expect(undone).toHaveBeenCalled();
  });
});
