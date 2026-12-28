import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "@/lib/queries";

const db = vi.hoisted(() => ({ updates: [] as { table: string; patch: object; ids: string[] }[], fail: false }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: {} }, error: null }) },
    from: (table: string) => ({
      update: (patch: object) => {
        const done = (ids: string[]) => ({
          select: async () => {
            db.updates.push({ table, patch, ids });
            return db.fail ? { data: null, error: { message: "boom" } } : { data: ids.map((id) => ({ id })), error: null };
          },
        });
        return { in: (_: string, ids: string[]) => done(ids), eq: (_: string, id: string) => done([id]) };
      },
    }),
  }),
}));
const cache = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("swr", () => ({
  default: vi.fn(),
  mutate: vi.fn(async (key: string, value?: unknown, opts?: { populateCache?: boolean }) => {
    if (value === undefined || opts?.populateCache === false) return;
    cache[key] = typeof value === "function" ? (value as (c: unknown) => unknown)(cache[key]) : value;
  }),
}));
const sync = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch: sync }));

import { moveTasks } from "./dayActions";
import { getToasts, __resetToasts } from "./toast";

const task = (id: string, due_date: string | null, over: Partial<Task> = {}): Task => ({
  id,
  title: id,
  status: "todo",
  due_date,
  scheduled_for: null,
  project_id: null,
  ...over,
});
const a = task("a", "2026-06-08");
const b = task("b", "2026-06-09", { project_id: "p" });
const c = task("c", null, { scheduled_for: "2026-06-09" });
const both = { due_date: "2026-06-10", scheduled_for: "2026-06-10" };
const changes = [
  { task: a, patch: both },
  { task: b, patch: both },
  { task: c, patch: { scheduled_for: "2026-06-10" } },
];

beforeEach(() => {
  db.updates = [];
  db.fail = false;
  cache["tasks:u"] = [a, b, c];
  cache["projectTasks:u:p"] = [b];
  sync.mockReset().mockResolvedValue({ ok: true, json: async () => ({ eventId: null }) });
  __resetToasts();
});

describe("moveTasks", () => {
  it("saves like changes together, updates every list and shows one Undo", async () => {
    expect(await moveTasks("u", changes, "3 moved to today")).toBe(true);
    expect(db.updates.map((u) => u.ids)).toEqual([["a", "b"], ["c"]]);
    expect(cache["tasks:u"]).toEqual([{ ...a, ...both }, { ...b, ...both }, { ...c, scheduled_for: "2026-06-10" }]);
    expect(cache["projectTasks:u:p"]).toEqual([{ ...b, ...both }]);
    expect(getToasts().map((t) => t.message)).toEqual(["3 moved to today"]);
    // Only tasks with a deadline are in Google Calendar.
    await vi.waitFor(() => expect(sync).toHaveBeenCalledTimes(2));
  });

  it("puts everything back with Undo", async () => {
    await moveTasks("u", changes, "3 moved to today");
    getToasts()[0].action!.run();
    await vi.waitFor(() => expect(db.updates).toHaveLength(5));
    expect(cache["tasks:u"]).toEqual([a, b, c]);
  });

  it("moves nothing on screen when saving fails", async () => {
    db.fail = true;
    expect(await moveTasks("u", changes, "3 moved to today")).toBe(false);
    expect(cache["tasks:u"]).toEqual([a, b, c]);
    expect(getToasts().map((t) => t.kind)).toEqual(["error"]);
  });
});
