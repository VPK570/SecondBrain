import { describe, it, expect } from "vitest";
import { buildWeeklyDayCounts } from "./weeklyCounts";

describe("buildWeeklyDayCounts", () => {
  it("returns all zeros for empty array", () => {
    expect(buildWeeklyDayCounts([])).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("counts a single task on Monday", () => {
    expect(buildWeeklyDayCounts([{ created_at: "2026-01-12T10:00:00Z" }])).toEqual([1, 0, 0, 0, 0, 0, 0]);
  });

  it("counts a single task on Sunday", () => {
    expect(buildWeeklyDayCounts([{ created_at: "2026-01-18T10:00:00Z" }])).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });

  it("counts multiple tasks across days", () => {
    const tasks = [
      { created_at: "2026-01-12T10:00:00Z" }, // Monday
      { created_at: "2026-01-12T14:00:00Z" }, // Monday
      { created_at: "2026-01-14T10:00:00Z" }, // Wednesday
      { created_at: "2026-01-18T10:00:00Z" }, // Sunday
    ];
    expect(buildWeeklyDayCounts(tasks)).toEqual([2, 0, 1, 0, 0, 0, 1]);
  });
});
