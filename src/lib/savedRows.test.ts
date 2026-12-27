import { Storage } from "happy-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Stands in for IndexedDB, which happy-dom doesn't have. */
const device = vi.hoisted(() => ({ rows: new Map<string, unknown>(), fails: false, hangs: false }));
vi.mock("idb-keyval", () => {
  const answer = async <T,>(work: () => T): Promise<T> => {
    if (device.hangs) return new Promise<T>(() => {});
    if (device.fails) throw new Error("the database is damaged");
    return work();
  };
  return {
    createStore: () => ({}),
    entries: () => answer(() => Array.from(device.rows.entries())),
    set: (key: string, rows: unknown) => answer(() => void device.rows.set(key, structuredClone(rows))),
    delMany: (keys: string[]) => answer(() => keys.forEach((key) => device.rows.delete(key))),
    clear: () => answer(() => device.rows.clear()),
  };
});

const OLD = "sb-data:v1:";
const ONE = [{ id: "1" }];

/** A fresh page load: what was in memory is gone, what is on the device stays. */
async function open(withDatabase = true) {
  vi.resetModules();
  vi.stubGlobal("indexedDB", withDatabase ? {} : undefined);
  return import("./savedRows");
}

beforeEach(() => {
  // Newer Node versions have an empty localStorage of their own that hides happy-dom's.
  vi.stubGlobal("localStorage", new Storage());
  device.rows.clear();
  device.fails = false;
  device.hangs = false;
});

describe("saved rows", () => {
  it("are there on the next visit, and are the same array each time", async () => {
    (await open()).writeSavedRows("tasks:u1", ONE);
    const next = await open();
    expect(next.readSavedRows("tasks:u1")).toBeUndefined();
    await next.loadSavedRows("u1");
    expect(next.readSavedRows("tasks:u1")).toEqual(ONE);
    expect(next.readSavedRows("tasks:u1")).toBe(next.readSavedRows("tasks:u1"));
    expect(localStorage.length).toBe(0);
  });

  it("are read for one user only, and what somebody else left is removed", async () => {
    device.rows.set("tasks:u1", ONE).set("projectTasks:u1:p", ONE).set("tasks:u2", ONE);
    const { loadSavedRows, savedKeys } = await open();
    await loadSavedRows("u1");
    expect(savedKeys("").sort()).toEqual(["projectTasks:u1:p", "tasks:u1"]);
    expect(Array.from(device.rows.keys()).sort()).toEqual(["projectTasks:u1:p", "tasks:u1"]);
  });

  it("don't replace what was written while they were being read", async () => {
    device.rows.set("tasks:u1", [{ id: "old" }]);
    const { loadSavedRows, readSavedRows, writeSavedRows } = await open();
    const loading = loadSavedRows("u1");
    writeSavedRows("tasks:u1", ONE);
    await loading;
    expect(readSavedRows("tasks:u1")).toEqual(ONE);
  });

  it("move over from localStorage once, without the text that is being typed", async () => {
    localStorage.setItem(`${OLD}tasks:u1`, JSON.stringify(ONE));
    localStorage.setItem(`${OLD}habits:u1`, "[{");
    localStorage.setItem(`${OLD}noteDraft:u1:n`, "{}");
    localStorage.setItem(`${OLD}drafts:u1`, "[]");
    localStorage.setItem("sb-theme", "dark");
    const { loadSavedRows, readSavedRows } = await open();
    await loadSavedRows("u1");
    expect(readSavedRows("tasks:u1")).toEqual(ONE);
    expect(device.rows.get("tasks:u1")).toEqual(ONE);
    expect(localStorage.getItem(`${OLD}tasks:u1`)).toBeNull();
    expect(localStorage.getItem(`${OLD}habits:u1`)).toBeNull();
    expect(localStorage.getItem(`${OLD}noteDraft:u1:n`)).toBe("{}");
    expect(localStorage.getItem(`${OLD}drafts:u1`)).toBe("[]");
    expect(localStorage.getItem("sb-theme")).toBe("dark");
  });

  it("stay in localStorage until they are safely in the database", async () => {
    localStorage.setItem(`${OLD}tasks:u1`, JSON.stringify(ONE));
    device.fails = true;
    const { loadSavedRows, readSavedRows } = await open();
    await loadSavedRows("u1");
    expect(readSavedRows("tasks:u1")).toEqual(ONE);
    expect(localStorage.getItem(`${OLD}tasks:u1`)).toBe(JSON.stringify(ONE));
  });

  it("go to localStorage in a browser without a database", async () => {
    (await open(false)).writeSavedRows("tasks:u1", ONE);
    const next = await open(false);
    await next.loadSavedRows("u1");
    expect(next.readSavedRows("tasks:u1")).toEqual(ONE);
  });

  it("don't hold up the app or signing out when the database never answers", async () => {
    vi.useFakeTimers();
    device.hangs = true;
    const { clearSavedRows, loadSavedRows, readSavedRows, writeSavedRows } = await open();
    const waiting = Promise.all([loadSavedRows("u1"), clearSavedRows()]);
    await vi.advanceTimersByTimeAsync(2000);
    await waiting;
    vi.useRealTimers();
    writeSavedRows("tasks:u1", ONE);
    expect(readSavedRows("tasks:u1")).toEqual(ONE);
  });

  it("survive a full localStorage", async () => {
    const full = new Storage();
    full.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    vi.stubGlobal("localStorage", full);
    const { keepText, readSavedRows, writeSavedRows } = await open(false);
    expect(() => writeSavedRows("tasks:u1", ONE)).not.toThrow();
    expect(() => keepText("drafts:u1", ONE)).not.toThrow();
    expect(readSavedRows("tasks:u1")).toEqual(ONE);
  });
});

describe("clearing", () => {
  it("removes everything of the user, and stops loads that began before it", async () => {
    localStorage.setItem("sb-theme", "dark");
    const { clearSavedRows, keepText, readSavedRows, savedRowsEpoch, writeSavedRows } = await open();
    writeSavedRows("tasks:u1", ONE);
    keepText("drafts:u1", ONE);
    const before = savedRowsEpoch();
    await clearSavedRows();
    writeSavedRows("tasks:u1", ONE, before);
    keepText("drafts:u1", ONE, before);
    expect(readSavedRows("tasks:u1")).toBeUndefined();
    expect(device.rows.size).toBe(0);
    expect(localStorage.length).toBe(1);
  });

  it("keeps rows that were still being read out of memory", async () => {
    device.rows.set("tasks:u1", ONE);
    const { clearSavedRows, loadSavedRows, readSavedRows } = await open();
    const loading = loadSavedRows("u1");
    await clearSavedRows();
    await loading;
    expect(readSavedRows("tasks:u1")).toBeUndefined();
  });

  it("can drop single lists", async () => {
    const { dropSavedRows, savedKeys, writeSavedRows } = await open();
    writeSavedRows("calendarEvents:u1:2026-01-01:1", ONE);
    writeSavedRows("tasks:u1", ONE);
    dropSavedRows(savedKeys("calendarEvents:"));
    expect(savedKeys("")).toEqual(["tasks:u1"]);
    expect(Array.from(device.rows.keys())).toEqual(["tasks:u1"]);
  });
});
