import { describe, expect, it, vi } from "vitest";
import type { HabitLog } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { byDay, crewTotals, doneEntries, levelFor, minutesOf, projectTime, rangeDays, type DoneInput } from "./done";

const at = (hour: number, minute = 0, day = 10) => new Date(2026, 5, day, hour, minute);
const iso = (hour: number, minute = 0, day = 10) => at(hour, minute, day).toISOString();
const NOW = at(16);
const TODAY = "2026-06-10";
const YESTERDAY = "2026-06-09";

const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, status: "done", due_date: null, project_id: null, ...over });
const habit = (id: string, target_count = 1, frequency: "daily" | "weekly" = "daily") => ({ id, name: id, icon: "", frequency, target_count, created_at: "" });
const log = (habit_id: string, logged_date: string, count = 1): HabitLog => ({ id: `${habit_id}${logged_date}`, habit_id, user_id: "u", logged_date, count, notes: null });
const focus = (id: string, task_id: string | null, started_at: string, ended_at: string | null) => ({ id, task_id, title: task_id ?? "gone", started_at, ended_at });
const input = (over: Partial<DoneInput> = {}): DoneInput => ({
  now: NOW,
  tasks: [],
  habits: [],
  logs: [],
  focus: [],
  study: [],
  subjects: [],
  ...over,
});

describe("rangeDays", () => {
  it("covers today, Monday to Sunday, and the whole month", () => {
    expect(rangeDays("today", NOW)).toEqual([TODAY]);
    const week = rangeDays("week", NOW);
    expect([week.length, week[0], week[6]]).toEqual([7, "2026-06-08", "2026-06-14"]);
    const month = rangeDays("month", NOW);
    expect([month.length, month[0], month[29]]).toEqual([30, "2026-06-01", "2026-06-30"]);
  });
  it("counts Sunday as the end of the week", () => {
    expect(rangeDays("week", at(12, 0, 14))[0]).toBe("2026-06-08");
  });
});

describe("doneEntries", () => {
  it("collects everything finished on the days asked for, newest day first", () => {
    const entries = doneEntries(
      input({
        tasks: [
          task("morning", { completed_at: iso(9) }),
          task("noon", { completed_at: iso(12) }),
          task("yesterday", { completed_at: iso(12, 0, 9) }),
          task("last week", { completed_at: iso(12, 0, 2) }),
          task("no time known"),
          task("open", { status: "todo", completed_at: null }),
        ],
        habits: [habit("walk"), habit("water", 8), habit("gym", 3, "weekly")],
        logs: [log("walk", TODAY), log("water", TODAY, 3), log("gym", YESTERDAY), log("deleted", TODAY)],
        focus: [
          focus("1", "noon", iso(10), iso(10, 30)),
          focus("2", "noon", iso(11), iso(11, 20)),
          focus("3", "slip", iso(11), iso(11)),
          focus("4", null, iso(15), null),
        ],
        study: [{ id: "s", subject_id: "os", duration_minutes: 45, notes: null, date: TODAY }],
        subjects: [{ id: "os", name: "Operating systems", exam_date: null, color: "" }],
      }),
      rangeDays("week", NOW)
    );
    expect(entries.map((e) => [e.day, e.type, e.title, e.minutes])).toEqual([
      [TODAY, "task", "noon", undefined],
      [TODAY, "task", "morning", undefined],
      [TODAY, "habit", "walk", undefined],
      [TODAY, "focus", "gone", 60],
      [TODAY, "focus", "noon", 50],
      [TODAY, "study", "Operating systems", 45],
      [YESTERDAY, "task", "yesterday", undefined],
      [YESTERDAY, "habit", "gym", undefined],
    ]);
    expect(byDay(entries).map((d) => [d.day, d.entries.length, d.minutes])).toEqual([
      [TODAY, 6, 155],
      [YESTERDAY, 2, 0],
    ]);
    expect([minutesOf(entries, "focus"), minutesOf(entries, "study")]).toEqual([110, 45]);
  });
});

describe("projectTime", () => {
  it("adds focus time up by project, also for tasks that are gone", () => {
    const tasks = [task("a", { project_id: "p" }), task("b", { project_id: "p" }), task("c")];
    const sessions = [
      focus("1", "a", iso(9), iso(9, 30)),
      focus("2", "b", iso(10), iso(10, 30)),
      focus("3", "c", iso(11), iso(11, 10)),
      focus("4", "deleted", iso(12), iso(12, 5)),
      focus("5", "a", iso(9, 0, 1), iso(12, 0, 1)),
    ];
    expect(projectTime(sessions, tasks, [{ id: "p", title: "College" }], [TODAY], NOW)).toEqual([
      { name: "College", minutes: 60 },
      { name: "No project", minutes: 15 },
    ]);
  });
});

describe("levels", () => {
  it("takes one step more each time", () => {
    const at5 = (total: number) => levelFor(total, 5);
    expect([0, 4, 5, 14, 15, 30].map((n) => at5(n).level)).toEqual([1, 1, 2, 2, 3, 4]);
    expect(at5(7)).toEqual({ level: 2, have: 2, need: 10 });
    expect(at5(-1).level).toBe(1);
  });

  it("uses real totals", () => {
    const totals = crewTotals(
      input({
        tasks: [task("a"), task("b", { status: "todo" })],
        habits: [habit("walk"), habit("water", 8)],
        logs: [log("walk", TODAY), log("walk", YESTERDAY), log("water", TODAY, 3)],
        focus: [focus("1", "a", iso(9), iso(10, 30))],
        study: [{ id: "s", subject_id: "os", duration_minutes: 45, notes: null, date: TODAY }],
      })
    );
    expect(totals).toEqual({ tasks: 1, habits: 2, hours: 2 });
  });
});
