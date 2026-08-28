import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { groupByDay } from "./groupByDay";

describe("groupByDay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0)); // Wednesday Jan 15
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("groups tasks by day label", () => {
    const tasks = [
      { id: "1", due_date: "2026-01-16", title: "Tomorrow task" },
      { id: "2", due_date: "2026-01-16", title: "Another tomorrow" },
      { id: "3", due_date: "2026-01-17", title: "Next day task" },
    ];
    const groups = groupByDay(tasks);
    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBe("Tomorrow");
    expect(groups[0].tasks).toHaveLength(2);
    expect(groups[1].label).toBe("Saturday");
    expect(groups[1].tasks).toHaveLength(1);
  });

  it("skips tasks with no due_date", () => {
    const tasks = [
      { id: "1", due_date: "2026-01-16", title: "Has date" },
      { id: "2", due_date: null, title: "No date" },
    ];
    const groups = groupByDay(tasks);
    expect(groups).toHaveLength(1);
    expect(groups[0].tasks).toHaveLength(1);
  });

  it("returns empty array for empty input", () => {
    expect(groupByDay([])).toEqual([]);
  });

  it("uses month-day format for dates beyond a week", () => {
    const tasks = [
      { id: "1", due_date: "2026-01-25", title: "Far out" },
    ];
    const groups = groupByDay(tasks);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("Jan 25");
  });
});
