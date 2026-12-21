import { describe, expect, it, vi } from "vitest";
import {
  backoffMs,
  flushQueue,
  isNetworkError,
  memoryStorage,
  newClientId,
  toQueued,
  type QueuedCapture,
  type SendOutcome,
} from "./queue";

const T0 = 1_000_000;

function inbox(body: string, createdAt: number, userId = "u1"): QueuedCapture {
  return toQueued({ kind: "inbox", userId, body, suggestedType: "note", source: "typed" }, createdAt, `id-${body}`);
}

describe("backoffMs", () => {
  it("doubles from 5s and caps at 10 minutes", () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([5_000, 10_000, 20_000, 40_000]);
    expect(backoffMs(50)).toBe(600_000);
  });
});

describe("isNetworkError", () => {
  it("recognizes browser fetch failures", () => {
    expect(isNetworkError("TypeError: Failed to fetch")).toBe(true);
    expect(isNetworkError("Load failed")).toBe(true);
    expect(isNetworkError("NetworkError when attempting to fetch resource.")).toBe(true);
    expect(isNetworkError("duplicate key value")).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });
});

describe("newClientId", () => {
  it("makes distinct UUIDs", () => {
    const a = newClientId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newClientId()).not.toBe(a);
  });
});

describe("flushQueue", () => {
  it("sends oldest first and removes what was sent", async () => {
    const storage = memoryStorage([inbox("b", T0 + 2), inbox("a", T0 + 1), inbox("c", T0 + 3)]);
    const order: string[] = [];
    const result = await flushQueue(
      storage,
      "u1",
      async (item) => {
        order.push(item.kind === "inbox" ? item.body : "");
        return "ok";
      },
      T0 + 10
    );
    expect(order).toEqual(["a", "b", "c"]);
    expect(result).toEqual({ sent: 3, remaining: 0, offline: false });
  });

  it("stops at a network failure and backs that item off", async () => {
    const storage = memoryStorage([inbox("a", T0 + 1), inbox("b", T0 + 2)]);
    const send = vi.fn(async (): Promise<SendOutcome> => "network");
    const result = await flushQueue(storage, "u1", send, T0 + 10);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ sent: 0, remaining: 2, offline: true });
    const a = (await storage.all()).find((i) => i.clientId === "id-a")!;
    expect(a.attempts).toBe(1);
    expect(a.nextAttemptAt).toBe(T0 + 10 + 5_000);
  });

  it("keeps going past an item that failed for another reason", async () => {
    const storage = memoryStorage([inbox("bad", T0 + 1), inbox("good", T0 + 2)]);
    const result = await flushQueue(
      storage,
      "u1",
      async (item) => (item.kind === "inbox" && item.body === "bad" ? "error" : "ok"),
      T0 + 10
    );
    expect(result).toEqual({ sent: 1, remaining: 1, offline: false });
  });

  it("treats a thrown network error like being offline", async () => {
    const storage = memoryStorage([inbox("a", T0 + 1)]);
    const result = await flushQueue(storage, "u1", async () => {
      throw new TypeError("Failed to fetch");
    }, T0 + 10);
    expect(result.offline).toBe(true);
  });

  it("skips items still backing off and items of other users", async () => {
    const waiting = { ...inbox("later", T0 + 1), nextAttemptAt: T0 + 60_000 };
    const storage = memoryStorage([waiting, inbox("theirs", T0 + 2, "u2"), inbox("mine", T0 + 3)]);
    const sent: string[] = [];
    const result = await flushQueue(
      storage,
      "u1",
      async (item) => {
        if (item.kind === "inbox") sent.push(item.body);
        return "ok";
      },
      T0 + 10
    );
    expect(sent).toEqual(["mine"]);
    expect(result.remaining).toBe(1);
  });

  it("retrying after a lost response reuses the same client id", async () => {
    const storage = memoryStorage([inbox("a", T0 + 1)]);
    const seen: string[] = [];
    await flushQueue(storage, "u1", async (item) => (seen.push(item.clientId), "network"), T0 + 10);
    await flushQueue(storage, "u1", async (item) => (seen.push(item.clientId), "ok"), T0 + 10 + 5_000);
    expect(seen).toEqual(["id-a", "id-a"]);
    expect(await storage.all()).toEqual([]);
  });
});
