import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Zen, type ZenProps } from "./Zen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const START = new Date(2026, 5, 10, 16, 0).getTime();
const MINUTE = 60_000;

let root: Root;
const calls = { onDone: vi.fn(), onStop: vi.fn(), onLeave: vi.fn(), onSteps: vi.fn() };
const props: ZenProps = {
  title: "Lab report",
  since: START,
  plan: { end: START + 30 * MINUTE, minutes: 30, text: "of about 30 min" },
  steps: [{ id: "a", text: "Draw the graph", done: false }],
  next: "Gym is at 6:00 pm",
  ...calls,
};
const show = (over: Partial<ZenProps> = {}) => act(() => root.render(<Zen {...props} {...over} />));
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const dialog = () => document.querySelector("[role=dialog]")!;
const text = () => dialog().textContent!;
const button = (name: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent!.trim() === name);
const stars = () => dialog().querySelectorAll("i").length;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  document.title = "Second Brain";
  const box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  Object.values(calls).forEach((call) => call.mockClear());
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("Zen", () => {
  it("counts up, with a star for every minute and the time in the tab", async () => {
    show();
    expect(text()).toContain("0:00");
    expect(stars()).toBe(0);
    await pass(2 * MINUTE + 5000);
    expect(text()).toContain("2:05");
    expect(text()).toContain("2 stars out");
    expect(stars()).toBe(2);
    expect(document.title).toBe("2:05 Lab report");
    act(() => root.render(null));
    expect(document.title).toBe("Second Brain");
  });

  it("shows the time left instead when the time is clicked, and says when it is up", async () => {
    show();
    await pass(10 * MINUTE);
    act(() => button("10:00")!.click());
    expect(text()).toContain("20:00");
    expect(text()).toContain("left of about 30 min");
    await pass(21 * MINUTE);
    expect(text()).toContain("1:00");
    expect(text()).toContain("over the time you planned");
  });

  it("picks up a timer that was started earlier, and never goes below zero", () => {
    show({ since: START - 65 * MINUTE });
    expect(text()).toContain("1:05:00");
    // The other device's clock is ahead.
    show({ since: START + 5000 });
    expect(text()).toContain("0:00");
  });

  it("fades the buttons when nothing moves, and brings them back", async () => {
    show();
    const bar = () => button("Done")!.parentElement!.className;
    await pass(3900);
    expect(bar()).not.toContain("opacity-0");
    await pass(200);
    expect(bar()).toContain("opacity-0");
    act(() => void window.dispatchEvent(new Event("pointermove")));
    expect(bar()).not.toContain("opacity-0");
  });

  it("reports what is pressed", () => {
    show();
    act(() => dialog().querySelector<HTMLElement>("[role=checkbox]")!.click());
    expect(calls.onSteps).toHaveBeenCalledWith([{ id: "a", text: "Draw the graph", done: true }]);
    act(() => button("Done")!.click());
    act(() => button("Stop")!.click());
    act(() => button("Leave, keep timing")!.click());
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect([calls.onDone, calls.onStop, calls.onLeave].map((call) => call.mock.calls.length)).toEqual([1, 1, 2]);
  });

  it("only offers to stop when the task is gone", () => {
    show({ onDone: undefined });
    expect(button("Done")).toBeUndefined();
    expect(button("Stop")).toBeDefined();
  });
});
