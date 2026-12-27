import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InboxItem } from "./queries";

const db = vi.hoisted(() => ({ updates: [] as { id: string; patch: Record<string, unknown> }[], fail: false }));
const tasks = vi.hoisted(() => ({ createTask: vi.fn(), deleteTask: vi.fn() }));
const notes = vi.hoisted(() => ({ createNoteFromInbox: vi.fn(), deleteNote: vi.fn() }));
const ai = vi.hoisted(() => ({ requestAiParse: vi.fn(), applyAiResult: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      update: (patch: Record<string, unknown>) => ({
        eq: (_c: string, id: string) => ({
          select: async () => {
            db.updates.push({ id, patch });
            return db.fail ? { data: null, error: { message: "no" } } : { data: [{ id }], error: null };
          },
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/taskActions", () => tasks);
vi.mock("@/lib/notes", () => notes);
vi.mock("@/lib/ai/client", () => ({ requestAiParse: ai.requestAiParse }));
vi.mock("@/lib/ai/apply", () => ({
  applyAiResult: ai.applyAiResult,
  summarize: () => "1 task added",
  detailsToContent: (text: string) => (text ? [{ type: "paragraph", content: text }] : null),
}));

import { dismissInboxItem, inboxToNote, inboxToTask, isAiSorted, sortWithAi } from "./inboxActions";
import { __resetToasts, getToasts } from "./toast";

const item: InboxItem = {
  id: "i1",
  body: "Fix bike\nfront tyre",
  source: "typed",
  state: "inbox",
  suggested_type: "idea",
  extracted_data: {},
  converted_task_id: null,
  created_at: "2026-12-27T10:00:00Z",
  processed_at: null,
};
const undo = () => getToasts()[getToasts().length - 1].action!.run();
const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
const asBefore = { state: "inbox", suggested_type: "idea", converted_task_id: null, processed_at: null };

beforeEach(() => {
  vi.clearAllMocks();
  __resetToasts();
  db.updates = [];
  db.fail = false;
  tasks.createTask.mockResolvedValue({ id: "t1" });
  tasks.deleteTask.mockResolvedValue(true);
  notes.createNoteFromInbox.mockResolvedValue({ id: "n1" });
  notes.deleteNote.mockResolvedValue(true);
});

describe("inbox actions", () => {
  it("makes a task with the rest of the text as details, and undoes both parts", async () => {
    expect(await inboxToTask("u", item)).toBe(true);
    expect(tasks.createTask).toHaveBeenCalledWith("u", {
      title: "Fix bike",
      content: [{ type: "paragraph", content: "front tyre" }],
    });
    expect(db.updates[0].patch).toMatchObject({ state: "converted", suggested_type: "task", converted_task_id: "t1" });
    undo();
    await wait();
    expect(tasks.deleteTask).toHaveBeenCalledWith("u", { id: "t1" });
    expect(db.updates[1].patch).toEqual(asBefore);
  });

  it("makes a note before it marks the item, and leaves the item when that fails", async () => {
    expect(await inboxToNote("u", item)).toBe(true);
    expect(db.updates[0].patch).toMatchObject({ state: "converted", suggested_type: "note" });
    undo();
    await wait();
    expect(notes.deleteNote).toHaveBeenCalledWith("u", { id: "n1" });
    expect(db.updates[1].patch).toEqual(asBefore);

    db.updates = [];
    notes.createNoteFromInbox.mockResolvedValue(null);
    expect(await inboxToNote("u", item)).toBe(false);
    expect(db.updates).toEqual([]);
  });

  it("hides a deleted item instead of removing it", async () => {
    await dismissInboxItem("u", item);
    expect(db.updates[0].patch).toMatchObject({ state: "dismissed" });
    undo();
    await wait();
    expect(db.updates[1].patch).toEqual(asBefore);
  });

  it("offers no Undo when the item couldn't be marked", async () => {
    db.fail = true;
    expect(await dismissInboxItem("u", item)).toBe(false);
    expect(getToasts().some((t) => t.action)).toBe(false);
  });
});

describe("sortWithAi", () => {
  it("reports success, nothing found and errors", async () => {
    ai.requestAiParse.mockResolvedValue({ transcript: "", items: [{}] });
    ai.applyAiResult.mockResolvedValue({ failed: 0 });
    expect(await sortWithAi("u", item)).toBe(true);
    expect(ai.applyAiResult).toHaveBeenCalledWith("u", expect.anything(), { source: "ai", sourceItemId: "i1" });
    ai.requestAiParse.mockResolvedValue({ transcript: "", items: [] });
    expect(await sortWithAi("u", item)).toBe(true);
    ai.requestAiParse.mockRejectedValue(new Error("Daily limit reached"));
    expect(await sortWithAi("u", item, true)).toBe(false);
    expect(getToasts()[getToasts().length - 1].message).toBe("Daily limit reached");
  });

  it("knows what the AI made itself", () => {
    expect(isAiSorted({ extracted_data: { ai_processed: true } })).toBe(true);
    expect(isAiSorted({ extracted_data: {} })).toBe(false);
  });
});
