import { describe, expect, it, vi } from "vitest";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { firstWeek, habitWeek, laterDays, movedMessage, nextDays, slipped, weekDays } from "./week";

/** June 2026: the 8th is a Monday, and it is Wednesday the 10th. */
const at = (day: number, hour = 16) => new Date(2026, 5, day, hour);
const NOW = at(10);
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, status: "todo", due_date: null, project_id: null, ...over });

describe("weeks", () => {
  it("run from Monday to Sunday", () => {
    expect([weekDays("this", NOW)[0], weekDays("this", NOW)[6]]).toEqual(["2026-06-08", "2026-06-14"]);
    expect([weekDays("last", NOW)[0], weekDays("last", NOW)[6]]).toEqual(["2026-06-01", "2026-06-07"]);
  });
  it("start with the last one on a Monday only", () => {
    expect([at(7), at(8), at(9)].map(firstWeek)).toEqual(["this", "last", "this"]);
  });
});

describe("slipped", () => {
  it("lists open tasks from earlier days, oldest first", () => {
    const tasks = [
      task("planned", { scheduled_for: "2026-06-09" }),
      task("due", { due_date: "2026-06-05" }),
      task("done", { due_date: "2026-06-05", status: "done" }),
      task("today", { due_date: "2026-06-10" }),
      task("earlier today", { due_date: at(10, 9).toISOString() }),
      task("deadline ahead", { scheduled_for: "2026-06-08", due_date: "2026-06-12" }),
      task("no day"),
    ];
    expect(slipped(tasks, NOW).map((item) => item.task.id)).toEqual(["due", "planned"]);
  });
});

describe("laterDays", () => {
  it("offers tomorrow and next Monday, once if they are the same", () => {
    expect(laterDays(NOW)).toEqual([
      { label: "Tomorrow", day: "2026-06-11" },
      { label: "Mon 15 Jun", day: "2026-06-15" },
    ]);
    expect(laterDays(at(14)).map((d) => d.day)).toEqual(["2026-06-15"]);
  });
  it("says how many moved", () => {
    expect(movedMessage(1, "2026-06-11", NOW)).toBe("1 task moved to tomorrow");
    expect(movedMessage(3, "2026-06-15", NOW)).toBe("3 tasks moved to Mon 15 Jun");
  });
});

describe("habitWeek", () => {
  const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
    id,
    name: id,
    icon: "",
    frequency: "daily",
    target_count: 1,
    created_at: at(1).toISOString(),
    ...over,
  });
  const log = (habit_id: string, day: string, count = 1): HabitLog => ({ id: habit_id + day, habit_id, user_id: "u", logged_date: day, count, notes: null });
  const week = (habits: Habit[], logs: HabitLog[], which: "this" | "last" = "this") =>
    habitWeek(habits, logs, weekDays(which, NOW), NOW).map(({ habit: { id }, count, of }) => [id, count, of]);

  it("counts kept days out of the days so far", () => {
    const water = habit("water", { target_count: 8 });
    const logs = [log("water", "2026-06-08", 8), log("water", "2026-06-09", 5), log("water", "2026-06-07", 8)];
    expect(week([water], logs)).toEqual([["water", 1, 3]]);
    expect(week([water], logs, "last")).toEqual([["water", 1, 7]]);
  });
  it("starts when the habit was made, unless it was ticked before", () => {
    const fresh = habit("new", { created_at: at(10, 9).toISOString() });
    expect(week([fresh], [])).toEqual([["new", 0, 1]]);
    expect(week([fresh], [log("new", "2026-06-09")])).toEqual([["new", 1, 2]]);
    expect(week([fresh], [], "last")).toEqual([]);
  });
  it("adds up weekly habits and leaves out monthly ones", () => {
    const gym = habit("gym", { frequency: "weekly", target_count: 3 });
    expect(week([gym, habit("rent", { frequency: "monthly" })], [log("gym", "2026-06-08"), log("gym", "2026-06-10")])).toEqual([["gym", 2, 3]]);
  });
});

describe("nextDays", () => {
  it("groups the next 7 days by day", () => {
    const tasks = [
      task("b", { due_date: "2026-06-12" }),
      task("a", { scheduled_for: "2026-06-12" }),
      task("last", { due_date: "2026-06-16" }),
      task("too far", { due_date: "2026-06-17" }),
      task("today", { due_date: "2026-06-10" }),
    ];
    expect(nextDays({ now: NOW, tasks }).map(({ day, items }) => [day, items.map((i) => i.title)])).toEqual([
      ["2026-06-12", ["a", "b"]],
      ["2026-06-16", ["last"]],
    ]);
  });
});
