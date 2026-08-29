import { describe, expect, it } from "vitest";
import { buildDashboardViews } from "./dashboardViews";
import type { Task } from "./queries";

function task(over: Partial<Task>): Task {
  return {
    id: Math.random().toString(36),
    title: "t",
    status: "todo",
    priority: "low",
    due_date: null,
    project_id: null,
    ...over,
  };
}

const now = new Date(2026, 7, 26); // Wed Aug 26 2026

describe("buildDashboardViews", () => {
  it("buckets overdue / today / upcoming and counts done today", () => {
    const yesterday = new Date(2026, 7, 25, 10).toISOString();
    const tomorrow = new Date(2026, 7, 27, 10).toISOString();

    const tasks = [
      task({ status: "done", updated_at: new Date(2026, 7, 26, 9).toISOString() }),
      task({ status: "todo", due_date: yesterday }), // overdue
      task({ status: "todo", due_date: tomorrow }), // upcoming
      task({ status: "todo", due_date: null }), // today
      task({ status: "done" }), // not done today
    ];

    const v = buildDashboardViews(tasks, now);
    expect(v.overdue).toHaveLength(1);
    expect(v.today).toHaveLength(1);
    expect(v.upcoming).toHaveLength(1);
    expect(v.doneTodayCount).toBe(1);
    expect(v.overdueCount).toBe(1);
  });

  it("builds weekly counts from created_at of done tasks", () => {
    const monday = new Date(2026, 7, 24, 12).toISOString(); // Mon
    const tasks = [task({ status: "done", created_at: monday })];
    expect(buildDashboardViews(tasks, now).weeklyData[0]).toBe(1);
  });
});
