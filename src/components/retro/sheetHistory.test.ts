import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { registerSheet } from "./sheetHistory";

// A small stand-in for the browser's history. Like the real one, go() takes a moment.
let entries: { url: string; state: Record<string, unknown> | null }[];
let index: number;
const realHistory = window.history;
const fake = {
  get state() {
    return entries[index].state;
  },
  pushState(state: Record<string, unknown>) {
    entries = entries.slice(0, index + 1).concat({ url: entries[index].url, state });
    index++;
  },
  go(delta: number) {
    setTimeout(() => {
      index += delta;
      window.dispatchEvent(new PopStateEvent("popstate", { state: entries[index].state }));
    }, 10);
  },
};
const visit = (url: string) => {
  entries = entries.slice(0, index + 1).concat({ url, state: { page: url } });
  index++;
};
const pressBack = () => {
  fake.go(-1);
  vi.advanceTimersByTime(1000);
};
const here = () => entries[index];

// Stands in for Next.js, which reloads its page tree on every event it hears.
const router = vi.fn();

beforeAll(() => {
  Object.defineProperty(window, "history", { value: fake, configurable: true });
  window.addEventListener("popstate", router);
});
afterAll(() => {
  Object.defineProperty(window, "history", { value: realHistory, configurable: true });
  window.removeEventListener("popstate", router);
  vi.useRealTimers();
});
beforeEach(() => {
  vi.useFakeTimers();
  router.mockClear();
  entries = [
    { url: "/more", state: { page: "/more" } },
    { url: "/today", state: { page: "/today" } },
  ];
  index = 1;
});

/** Like <Sheet>: closing it takes it off the list. */
function openSheet() {
  const sheet = {
    open: true,
    close: () => {
      sheet.open = false;
      handle.release();
    },
  };
  const handle = registerSheet(sheet.close);
  return sheet;
}

describe("sheetHistory", () => {
  it("closes the sheet on Back and stays on the page", () => {
    const sheet = openSheet();
    expect(here().state).toEqual({ page: "/today", sbSheet: 1 });
    pressBack();
    expect(sheet.open).toBe(false);
    expect(here()).toEqual({ url: "/today", state: { page: "/today" } });
    expect(router).not.toHaveBeenCalled();
  });

  it("removes its entry when the sheet is closed another way", () => {
    openSheet().close();
    vi.advanceTimersByTime(1000);
    expect(index).toBe(1);
    expect(router).not.toHaveBeenCalled();
    pressBack();
    expect(here().url).toBe("/more");
  });

  it.each([0, 299, 301, 305])("survives closing and opening again %i ms later", (gap) => {
    openSheet().close();
    vi.advanceTimersByTime(gap);
    const sheet = openSheet();
    vi.advanceTimersByTime(1000);
    expect(sheet.open).toBe(true);
    expect(here().state?.sbSheet).toBe(1);
    pressBack();
    expect(sheet.open).toBe(false);
    expect(here()).toEqual({ url: "/today", state: { page: "/today" } });
  });

  it("closes one sheet at a time", () => {
    const outer = openSheet();
    const inner = openSheet();
    pressBack();
    expect([outer.open, inner.open]).toEqual([true, false]);
    pressBack();
    expect(outer.open).toBe(false);
    expect(here().state?.sbSheet).toBeUndefined();
  });

  it("takes one Back to return from a page the sheet opened", () => {
    openSheet().close();
    visit("/notes");
    vi.advanceTimersByTime(1000);
    expect(here().url).toBe("/notes");
    pressBack();
    expect(here()).toEqual({ url: "/today", state: { page: "/today" } });
  });
});
