import { Storage } from "happy-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cache = new Map<string, unknown>();
const revalidated: string[] = [];

vi.mock("swr", () => ({
  mutate: vi.fn(async (key: string, value?: unknown, opts?: { revalidate?: boolean; populateCache?: boolean }) => {
    // Only keeps loads out until the request has ended. rows.test.tsx checks that with the real SWR.
    if (opts?.populateCache === false) return void (await value);
    if (value === undefined && opts === undefined) {
      revalidated.push(key);
      return cache.get(key);
    }
    const next = typeof value === "function" ? (value as (c: unknown) => unknown)(cache.get(key)) : value;
    cache.set(key, next);
    return next;
  }),
}));

const outbox = vi.hoisted(() => ({ kept: [] as unknown[], works: true, busy: false }));
vi.mock("@/lib/offline/outbox", () => ({
  mustWait: (changes: unknown[]) => outbox.busy && changes.length > 0,
  keepChanges: async (changes: unknown[]) => (outbox.works && outbox.kept.push(...changes), outbox.works),
}));

import { edit } from "@/lib/offline/changes";
import { runMutation, SILENT_BLOCK_MESSAGE, isEmptyResult } from "./mutate";
import { clearSavedRows, writeSavedRows } from "./savedRows";
import { getToasts, __resetToasts } from "./toast";

// Newer Node versions have an empty localStorage of their own that hides happy-dom's.
vi.stubGlobal("localStorage", new Storage());

type Item = { id: string; title: string };

beforeEach(() => {
  cache.clear();
  revalidated.length = 0;
  clearSavedRows();
  __resetToasts();
  outbox.kept = [];
  outbox.works = true;
  outbox.busy = false;
  vi.restoreAllMocks();
});

describe("runMutation", () => {
  it("applies optimistic update and keeps it on success", async () => {
    cache.set("tasks:u", [{ id: "1", title: "a" }]);
    const res = await runMutation<Item[], Item[]>({
      key: "tasks:u",
      optimistic: (c) => [...(c ?? []), { id: "2", title: "b" }],
      request: async () => ({ data: [{ id: "2", title: "b" }], error: null }),
      successMsg: "Saved",
    });
    expect(res.ok).toBe(true);
    expect(cache.get("tasks:u")).toHaveLength(2);
    expect(revalidated).toContain("tasks:u");
    expect(getToasts().map((t) => t.kind)).toEqual(["success"]);
  });

  it("rolls back and toasts on a database error", async () => {
    const original = [{ id: "1", title: "a" }];
    cache.set("tasks:u", original);
    const res = await runMutation<Item[]>({
      key: "tasks:u",
      optimistic: () => [],
      request: async () => ({ data: null, error: { message: "boom" } }),
    });
    expect(res).toEqual({ ok: false, error: "boom" });
    expect(cache.get("tasks:u")).toBe(original);
    expect(getToasts()[0]).toMatchObject({ kind: "error", message: "Couldn't save: boom" });
  });

  it("treats null data as a silent RLS block", async () => {
    cache.set("k", [1]);
    const res = await runMutation<number[]>({
      key: "k",
      optimistic: () => [1, 2],
      request: async () => ({ data: null, error: null }),
    });
    expect(res).toEqual({ ok: false, error: SILENT_BLOCK_MESSAGE });
    expect(cache.get("k")).toEqual([1]);
  });

  it("treats an empty array as a silent RLS block", async () => {
    const res = await runMutation({ request: async () => ({ data: [], error: null }) });
    expect(res.ok).toBe(false);
  });

  it("accepts null data when expectData is false", async () => {
    const res = await runMutation({
      request: async () => ({ data: null, error: null }),
      expectData: false,
    });
    expect(res.ok).toBe(true);
    expect(getToasts()).toHaveLength(0);
  });

  it("catches thrown errors and respects toastOnError=false", async () => {
    const res = await runMutation({
      request: async () => {
        throw new Error("network down");
      },
      toastOnError: false,
    });
    expect(res).toEqual({ ok: false, error: "network down" });
    expect(getToasts()).toHaveLength(0);
  });

  it("starts from the saved rows when nothing has loaded yet, and undoes to them", async () => {
    writeSavedRows("tasks:u", [{ id: "1", title: "a" }, { id: "2", title: "b" }]);
    let during: unknown;
    const res = await runMutation<Item[]>({
      key: "tasks:u",
      optimistic: (c) => (c ?? []).filter((i) => i.id !== "1"),
      request: async () => {
        during = cache.get("tasks:u");
        return { data: null, error: { message: "boom" } };
      },
    });
    expect(during).toEqual([{ id: "2", title: "b" }]);
    expect(res.ok).toBe(false);
    // Back to "nothing loaded", which shows the saved rows again.
    expect(cache.get("tasks:u")).toBeUndefined();
  });

  it("leaves a list alone that has neither loaded nor saved rows", async () => {
    const optimistic = vi.fn(() => []);
    await runMutation<Item[]>({ key: "tasks:u", optimistic, request: async () => ({ data: [], error: null }), expectData: false });
    expect(optimistic).not.toHaveBeenCalled();
    expect(cache.has("tasks:u")).toBe(false);
    expect(revalidated).toEqual(["tasks:u"]);
  });

  it("changes several lists at once and puts each one back", async () => {
    const a = [{ id: "1", title: "a" }];
    const b = [{ id: "1", title: "a" }, { id: "2", title: "b" }];
    cache.set("tasks:u", b);
    cache.set("projectTasks:u:p", a);
    let during: unknown[] = [];
    await runMutation<Item[]>({
      key: ["tasks:u", "projectTasks:u:p"],
      optimistic: (c) => (c ?? []).filter((i) => i.id !== "1"),
      request: async () => {
        during = [cache.get("tasks:u"), cache.get("projectTasks:u:p")];
        return { data: null, error: { message: "boom" } };
      },
    });
    expect(during).toEqual([[{ id: "2", title: "b" }], []]);
    expect(cache.get("tasks:u")).toBe(b);
    expect(cache.get("projectTasks:u:p")).toBe(a);
  });

  it("names the migration when a column is missing", async () => {
    const res = await runMutation({
      request: async () => ({ data: null, error: { code: "PGRST204", message: "Could not find the 'client_id' column of 'tasks' in the schema cache" } }),
    });
    expect(res).toMatchObject({ ok: false, error: expect.stringContaining("016_capture_client_id.sql") });
  });

  it("revalidates extra keys on success", async () => {
    await runMutation({
      request: async () => ({ data: { id: 1 }, error: null }),
      revalidateKeys: ["a", "b"],
    });
    expect(revalidated).toEqual(["a", "b"]);
  });
});

describe("isEmptyResult", () => {
  it("handles null, undefined, [] and values", () => {
    expect(isEmptyResult(null)).toBe(true);
    expect(isEmptyResult(undefined)).toBe(true);
    expect(isEmptyResult([])).toBe(true);
    expect(isEmptyResult([1])).toBe(false);
    expect(isEmptyResult({})).toBe(false);
  });
});

describe("without a connection", () => {
  const change = edit("u", "tasks", "1", { title: "b" });
  const original = [{ id: "1", title: "a" }];
  const save = (request: () => Promise<{ data: Item[] | null; error: { message: string } | null }>, offline = [change]) =>
    runMutation<Item[], Item[]>({ key: "tasks:u", optimistic: () => [{ id: "1", title: "b" }], request, offline, successMsg: "Saved" });
  const works = async () => ({ data: [{ id: "1", title: "b" }], error: null });
  const unreachable = async () => ({ data: null, error: { message: "TypeError: Failed to fetch" } });

  beforeEach(() => void cache.set("tasks:u", original));

  it("keeps the change instead of asking the server, and says it worked", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const request = vi.fn(works);
    expect(await save(request)).toEqual({ ok: true, data: null, waits: true });
    expect(request).not.toHaveBeenCalled();
    expect(outbox.kept).toEqual([change]);
    // The list as it was loaded stays as it is: useRows puts the change in.
    expect(cache.get("tasks:u")).toBe(original);
    expect(getToasts().map(({ message }) => message)).toEqual(["Saved"]);
  });

  it("keeps it when the server turns out to be out of reach, or the request breaks off", async () => {
    expect(await save(unreachable)).toMatchObject({ ok: true, waits: true });
    expect(await save(async () => Promise.reject(new TypeError("Load failed")))).toMatchObject({ ok: true, waits: true });
    expect(outbox.kept).toHaveLength(2);
    expect(cache.get("tasks:u")).toBe(original);
  });

  it("waits behind an earlier change of the same row, also with a connection", async () => {
    outbox.busy = true;
    expect(await save(works)).toMatchObject({ waits: true });
  });

  it("fails as before when the device can't keep it, or it can't wait", async () => {
    expect(await save(unreachable, [])).toMatchObject({ ok: false });
    outbox.works = false;
    expect(await save(unreachable)).toMatchObject({ ok: false });
    expect(cache.get("tasks:u")).toBe(original);
    expect(getToasts().every(({ kind }) => kind === "error")).toBe(true);
  });

  it("doesn't keep what the database refused", async () => {
    expect(await save(async () => ({ data: null, error: { message: "boom" } }))).toMatchObject({ ok: false, error: "boom" });
    expect(outbox.kept).toEqual([]);
  });
});
