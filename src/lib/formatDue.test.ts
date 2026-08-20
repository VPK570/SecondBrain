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
    expect(formatDue(null)).toBe("No due date");
  });

  it("returns 'Today' for today's date", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-15")).toBe("Today");
  });

  it("returns 'Yesterday' for yesterday", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-14")).toBe("Yesterday");
  });

  it("returns 'Tomorrow' for tomorrow", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-16")).toBe("Tomorrow");
  });

  it("returns overdue text for past dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-12")).toBe("3d overdue");
  });

  it("returns 'in Xd' for near future dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-19")).toBe("in 4d");
  });

  it("returns formatted date for far future dates", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-03-22")).toBe("Mar 22");
  });

  it("handles ISO datetime strings", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(formatDue("2026-01-15T08:30:00Z")).toBe("Today");
  });
});
