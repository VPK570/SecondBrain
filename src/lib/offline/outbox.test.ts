// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { edit, type Change } from "./changes";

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
    values: () => answer(() => Array.from(device.rows.values())),
    setMany: (list: [string, unknown][]) => answer(() => list.forEach(([key, value]) => device.rows.set(key, structuredClone(value)))),
    delMany: (keys: string[]) => answer(() => keys.forEach((key) => device.rows.delete(key))),
  };
});

/** A fresh page load: what was in memory is gone, what is on the device stays. */
async function open(withDatabase = true) {
  vi.resetModules();
  vi.stubGlobal("indexedDB", withDatabase ? {} : undefined);
  return import("./outbox");
}

const change = (title: string) => edit("u1", "tasks", "a", { title });
const titles = (changes: Change[]) => changes.map(({ values }) => values.title);

beforeEach(() => {
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.useRealTimers();
  device.rows.clear();
  device.fails = false;
  device.hangs = false;
});

describe("changes that wait", () => {
  it("are there on the next visit, in the order they were made", async () => {
    vi.useFakeTimers({ now: 5_000, toFake: ["Date"] });
    const first = await open();
    await first.keepChanges([change("One"), change("Two")]);
    // The clock went back.
    vi.setSystemTime(1_000);
    await first.keepChanges([change("Three")]);
    const next = await open();
    expect(next.waitingChanges()).toEqual([]);
    await next.loadChanges();
    expect(titles(next.waitingChanges())).toEqual(["One", "Two", "Three"]);
  });

  it("show at once, before the device has saved them", async () => {
    const outbox = await open();
    const saving = outbox.keepChanges([change("One")]);
    expect(titles(outbox.waitingChanges())).toEqual(["One"]);
    expect(await saving).toBe(true);
  });

  it("are not kept without a database, or when it fails", async () => {
    expect(await (await open(false)).keepChanges([change("One")])).toBe(false);
    const outbox = await open();
    device.fails = true;
    expect(await outbox.keepChanges([change("One")])).toBe(false);
    expect(outbox.waitingChanges()).toEqual([]);
  });

  it("don't get lost when the device is read at the same time", async () => {
    const outbox = await open();
    const reading = outbox.readChanges();
    const saving = outbox.keepChanges([change("One")]);
    await Promise.all([reading, saving]);
    expect(titles(outbox.waitingChanges())).toEqual(["One"]);
  });

  it("are gone from the device once they are dropped", async () => {
    const outbox = await open();
    await outbox.keepChanges([change("One"), change("Two")]);
    await outbox.dropChanges([outbox.waitingChanges()[0].id]);
    expect(titles(outbox.waitingChanges())).toEqual(["Two"]);
    expect(device.rows.size).toBe(1);
  });

  it("don't keep the app from opening when the database is silent", async () => {
    vi.useFakeTimers();
    device.hangs = true;
    const opening = (await open()).loadChanges();
    await vi.advanceTimersByTimeAsync(1_500);
    await expect(opening).resolves.toBeUndefined();
  });

  it("hear about an answer of the database only while something waits", async () => {
    const outbox = await open();
    const heard = vi.fn();
    const stop = outbox.subscribeAnswers(heard);
    outbox.databaseAnswered();
    expect(heard).not.toHaveBeenCalled();
    await outbox.keepChanges([change("One")]);
    outbox.databaseAnswered();
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    outbox.databaseAnswered();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("reach the other tabs", async () => {
    const tabs: { onmessage?: () => void }[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        onmessage?: () => void;
        constructor() {
          tabs.push(this);
        }
        postMessage() {
          tabs.filter((tab) => tab !== this).forEach((tab) => tab.onmessage?.());
        }
      }
    );
    const one = await open();
    await one.loadChanges();
    const two = await open();
    await two.loadChanges();
    await one.keepChanges([change("One")]);
    await vi.waitFor(() => expect(titles(two.waitingChanges())).toEqual(["One"]));
  });
});
