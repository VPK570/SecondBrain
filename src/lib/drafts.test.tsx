import { Storage } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ useUser: () => ({ id: "u1", name: "Sam", email: null }) }));

import { discardDrafts, sameJson, useDraft, type DraftField } from "./drafts";
import { readSavedRows } from "./savedRows";

vi.stubGlobal("localStorage", new Storage());
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let field: DraftField<string>;
/** Answers the oldest save that is waiting for one. */
let answer: ((ok: boolean) => void)[] = [];
const save = vi.fn((_value: string) => new Promise<boolean>((resolve) => answer.push(resolve)));

function Box({ live }: { live: string }) {
  field = useDraft("box", live, save, (value) => value !== "");
  return null;
}
const show = (live: string) => act(() => root.render(<Box live={live} />));
const hide = () => act(() => root.render(null));
const type = (value: string) => act(() => field.set(value));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const reply = (ok: boolean) =>
  act(async () => {
    answer.shift()!(ok);
  });
const stored = () => readSavedRows<{ value: string }>("drafts:u1")?.map((row) => row.value) ?? [];

beforeEach(() => {
  vi.useFakeTimers();
  root = createRoot(document.createElement("div"));
  answer = [];
  save.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  discardDrafts("box");
  vi.useRealTimers();
});

describe("useDraft", () => {
  it("shows the live value until something is typed", () => {
    show("old");
    show("new");
    expect(field.value).toBe("new");
  });

  it("keeps what is typed while the list refreshes, and saves it once typing stops", async () => {
    show("old");
    type("mil");
    await wait(500);
    type("milk");
    show("changed elsewhere");
    expect(field.value).toBe("milk");
    await wait(500);
    expect(save).not.toHaveBeenCalled();
    await wait(300);
    expect(save.mock.calls).toEqual([["milk"]]);
    expect(field.state).toBe("saving");

    await reply(true);
    expect(field).toMatchObject({ value: "milk", state: "saved" });
    show("milk");
    show("bread");
    expect(field).toMatchObject({ value: "bread", state: undefined });
  });

  it("saves the newest text after a save that was still running", async () => {
    show("old");
    type("a");
    await wait(800);
    type("ab");
    await wait(800);
    expect(save).toHaveBeenCalledTimes(1);
    await reply(true);
    expect(save.mock.calls).toEqual([["a"], ["ab"]]);
    expect(field.value).toBe("ab");
    await reply(true);
    expect(field.state).toBe("saved");
  });

  it("saves at once when its component goes away", async () => {
    show("old");
    type("milk");
    hide();
    expect(save.mock.calls).toEqual([["milk"]]);
    await reply(true);
    show("bread");
    expect(field.value).toBe("bread");
  });

  it("keeps text that couldn't be saved, on the device too, until it can", async () => {
    show("old");
    type("milk");
    hide();
    await reply(false);
    expect(stored()).toEqual(["milk"]);

    show("old");
    expect(field).toMatchObject({ value: "milk", state: "failed" });
    act(() => field.retry());
    await reply(true);
    expect(field.state).toBe("saved");
    expect(stored()).toEqual([]);
  });

  it("goes back to the live value when the text is thrown away", async () => {
    show("old");
    type("milk");
    await wait(800);
    await reply(false);
    act(() => field.discard());
    expect(field).toMatchObject({ value: "old", state: undefined });
    expect(stored()).toEqual([]);
  });

  it("never saves a value that isn't ready", async () => {
    show("old");
    type("");
    await wait(5000);
    expect(field.value).toBe("");
    hide();
    expect(save).not.toHaveBeenCalled();
    show("old");
    expect(field.value).toBe("old");
  });
});

it("compares jsonb without minding the order of keys", () => {
  expect(sameJson([{ id: "1", text: "a", done: false }], [{ done: false, id: "1", text: "a" }])).toBe(true);
  expect(sameJson([{ id: "1" }], [{ id: "1", done: true }])).toBe(false);
  expect(sameJson([], {})).toBe(false);
  expect(sameJson(null, "")).toBe(false);
});
