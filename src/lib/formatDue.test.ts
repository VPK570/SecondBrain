import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { formatDue } from "./formatDue";

describe("formatDue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 'No due date' for null", () => {
    expect(formatDue(null)).toEqual({ text: "No due date", overdue: false });
  });

  it("returns 'Today' for today's date", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-15")).toEqual({ text: "Today", overdue: false });
  });

  it("returns 'Yesterday' for yesterday", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-14")).toEqual({ text: "Yesterday", overdue: true });
  });

  it("returns 'Tomorrow' for tomorrow", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-16")).toEqual({ text: "Tomorrow", overdue: false });
  });

  it("returns overdue text for past dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-12")).toEqual({ text: "3d overdue", overdue: true });
  });

  it("returns 'in Xd' for near future dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-19")).toEqual({ text: "in 4d", overdue: false });
  });

  it("returns formatted date for far future dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-03-22")).toEqual({ text: "Mar 22", overdue: false });
  });

  it("handles timed due dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue(new Date(2026, 0, 15, 14, 30).toISOString())).toEqual({ text: "Today", overdue: false });
    expect(formatDue(new Date(2026, 0, 15, 8, 30).toISOString())).toEqual({ text: "Today", overdue: true });
  });
});
