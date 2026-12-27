import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetToasts, dismissToast, getToasts, showToast, toast } from "./toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  __resetToasts();
  vi.useRealTimers();
});

describe("toast", () => {
  it("goes away by itself, errors later than the rest", () => {
    toast.success("Saved");
    toast.error("Couldn't save");
    vi.advanceTimersByTime(2500);
    expect(getToasts().map((t) => t.message)).toEqual(["Couldn't save"]);
    vi.advanceTimersByTime(3500);
    expect(getToasts()).toEqual([]);
  });

  it("stays when the duration is 0, until dismissed", () => {
    const id = showToast("info", "Working", { durationMs: 0 });
    vi.advanceTimersByTime(60_000);
    expect(getToasts()).toHaveLength(1);
    dismissToast(id);
    expect(getToasts()).toEqual([]);
  });

  it("keeps the newest three", () => {
    ["a", "b", "c", "d"].forEach((m) => toast.info(m));
    expect(getToasts().map((t) => t.message)).toEqual(["b", "c", "d"]);
  });

  it("offers Undo for 6 seconds", () => {
    toast.undo("Task done", () => {});
    expect(getToasts()[0].action?.label).toBe("Undo");
    vi.advanceTimersByTime(5999);
    expect(getToasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(getToasts()).toEqual([]);
  });

  it("runs the action once and then dismisses the toast", () => {
    const run = vi.fn();
    toast.undo("Task done", run);
    const { action } = getToasts()[0];
    action?.run();
    action?.run();
    expect(run).toHaveBeenCalledTimes(1);
    expect(getToasts()).toEqual([]);
  });
});
