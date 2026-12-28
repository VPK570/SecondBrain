import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewChange } from "./changes";
import type { QueuedCapture } from "./queue";

const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], fail: null as { message: string; code?: string } | null, deleted: vi.fn() }));
const store = vi.hoisted(() => ({ items: {} as Record<string, unknown> }));
const outbox = vi.hoisted(() => ({ changes: [] as NewChange[], works: true }));
const ai = vi.hoisted(() => ({ apply: vi.fn(), parse: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        const run = async () => (db.fail ? { data: null, error: db.fail } : (db.rows.push(row), { data: { id: "new", ...row }, error: null }));
        return { select: () => ({ maybeSingle: run, then: (done: (v: unknown) => void) => run().then((r) => done({ ...r, data: r.data && [r.data] })) }) };
      },
      select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: db.rows.find((row) => row.client_id === id) ?? null, error: null }) }) }),
    }),
  }),
}));
vi.mock("@/lib/taskActions", () => ({ normalizePatch: (_: unknown, patch: object) => patch, syncCalendar: vi.fn(), taskKeys: () => [], deleteTask: db.deleted }));
vi.mock("@/lib/ai/apply", () => ({ applyAiResult: ai.apply }));
vi.mock("@/lib/ai/client", () => ({ blobToBase64: async () => "", requestAiParse: ai.parse }));
vi.mock("./outbox", () => ({
  mustWait: () => false,
  keepChanges: async (changes: NewChange[]) => (outbox.works && outbox.changes.push(...changes), outbox.works),
}));
vi.mock("./storage", () => ({
  queueAvailable: () => true,
  idbStorage: {
    all: async () => Object.values(store.items),
    put: async (item: QueuedCapture) => void (store.items[item.clientId] = item),
    remove: async (id: string) => void delete store.items[id],
  },
}));

import { capture, captureOrQueue, sendCapture } from "./send";

const milk = { kind: "task", userId: "u", fields: { title: "Milk", due_date: null, project_id: null, recurrence_rule: "daily" } } as const;
const waiting = () => Object.values(store.items) as QueuedCapture[];

beforeEach(() => {
  db.rows = [];
  db.fail = null;
  db.deleted.mockReset().mockResolvedValue(true);
  store.items = {};
  outbox.changes = [];
  outbox.works = true;
  ai.apply.mockReset();
  ai.parse.mockReset();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

describe("capture", () => {
  it("saves online and can take it back", async () => {
    const saved = await capture(milk);
    expect(saved).toMatchObject({ result: "sent", task: { title: "Milk", recurrence_rule: "daily" } });
    expect(await saved.undo()).toBe(true);
    expect(db.deleted).toHaveBeenCalledWith("u", expect.objectContaining({ title: "Milk" }));
  });

  it("waits with the other changes without a connection, under the id it will have", async () => {
    db.fail = { message: "TypeError: Failed to fetch" };
    const saved = await capture(milk);
    expect(saved.result).toBe("queued");
    const [change] = outbox.changes;
    expect(outbox.changes).toMatchObject([
      { kind: "add", table: "tasks", values: { title: "Milk", status: "todo", client_id: change.rowId, recurrence_rule: "daily" } },
    ]);
    expect(waiting()).toHaveLength(0);
    // Deleting it works offline too, and waits behind it.
    expect(await saved.undo()).toBe(true);
    expect(db.deleted).toHaveBeenCalledWith("u", expect.objectContaining({ id: change.rowId }));
  });

  it("doesn't even ask while the device is offline, and says so when it can't wait either", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const note = { kind: "inbox", userId: "u", body: "Idea", suggestedType: "note", source: "typed" } as const;
    expect(await captureOrQueue(note)).toBe("queued");
    expect(outbox.changes).toMatchObject([{ kind: "add", table: "inbox_items", values: { body: "Idea", state: "inbox" } }]);
    expect(db.rows).toHaveLength(0);
    outbox.works = false;
    expect(await captureOrQueue(note)).toBe("failed");
  });

  it("still sends a task that an older version of the app left in the queue", async () => {
    const old: QueuedCapture = { ...milk, clientId: "c1", createdAt: 0, attempts: 0, nextAttemptAt: 0 };
    expect(await sendCapture(old)).toBe("ok");
    expect(db.rows).toMatchObject([{ id: "c1", client_id: "c1", title: "Milk" }]);
  });

  it("treats a duplicate as saved and other errors as failed", async () => {
    db.fail = { message: "duplicate key", code: "23505" };
    expect(await captureOrQueue(milk)).toBe("sent");
    db.fail = { message: "permission denied" };
    expect(await captureOrQueue(milk)).toBe("failed");
    expect(waiting()).toHaveLength(0);
  });
});

describe("a voice clip from the queue", () => {
  const clip = (transcript: string, items: object[]) =>
    ({ kind: "voice", clientId: "v1", userId: "u", createdAt: 0, attempts: 0, nextAttemptAt: 0, parsed: { transcript, items } }) as unknown as QueuedCapture;
  const summary = (over: object) => ({ tasks: 0, unsure: 0, notes: 0, failed: 0, ...over });

  it("keeps the words when the AI saw nothing in them or saved only some", async () => {
    ai.apply.mockResolvedValue(summary({}));
    expect(await sendCapture(clip("hmm the blue one", []))).toBe("ok");
    ai.apply.mockResolvedValue(summary({ tasks: 1, failed: 1 }));
    expect(await sendCapture(clip("milk and bread", [{}, {}]))).toBe("ok");
    expect(db.rows.map(({ body }) => body)).toEqual(["hmm the blue one", "milk and bread"]);
  });

  it("tries the whole clip again when none of it was saved", async () => {
    ai.apply.mockResolvedValue(summary({ failed: 2 }));
    expect(await sendCapture(clip("milk and bread", [{}, {}]))).toBe("error");
    expect(db.rows).toHaveLength(0);
  });
});
