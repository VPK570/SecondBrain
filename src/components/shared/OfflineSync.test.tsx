import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  waiting: [] as { userId: string }[],
  answer: null as (() => void) | null,
  send: vi.fn(async () => 0),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }) } }),
}));
vi.mock("@/lib/session", () => ({ useUser: () => ({ id: "u1" }) }));
vi.mock("@/lib/noteDrafts", () => ({ resumeNotes: () => {} }));
vi.mock("@/lib/offline/storage", () => ({ queueAvailable: () => true, idbStorage: { all: async () => [] } }));
vi.mock("@/lib/offline/send", () => ({ sendCapture: vi.fn() }));
vi.mock("@/lib/offline/sendChanges", () => ({ sendChanges: fake.send }));
vi.mock("@/lib/offline/outbox", () => ({
  waitingChanges: () => fake.waiting,
  subscribeChanges: () => () => {},
  subscribeAnswers: (listener: () => void) => {
    fake.answer = listener;
    return () => void (fake.answer = null);
  },
}));

import { __resetToasts, getToasts } from "@/lib/toast";
import { OfflineSync } from "./OfflineSync";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const show = () => act(async () => root.render(<OfflineSync />));

beforeEach(() => {
  fake.waiting = [{ userId: "u1" }];
  fake.send.mockReset().mockResolvedValue(0);
  __resetToasts();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(async () => root.unmount()));

it("tries again when a list has loaded, without waiting for the browser to notice the connection", async () => {
  await show();
  expect(fake.send).toHaveBeenCalledTimes(1);
  fake.send.mockResolvedValue(2);
  await act(async () => fake.answer!());
  await vi.waitFor(() => expect(getToasts().map((t) => t.message)).toEqual(["Back online, 2 things saved"]));
  expect(fake.send).toHaveBeenCalledTimes(2);
});

it("leaves changes of someone else alone", async () => {
  fake.waiting = [{ userId: "u2" }];
  await show();
  await act(async () => fake.answer!());
  expect(fake.send).not.toHaveBeenCalled();
});
