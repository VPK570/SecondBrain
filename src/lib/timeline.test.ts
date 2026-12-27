import { describe, expect, it } from "vitest";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Assignment, Task } from "@/lib/queries";
import type { CalendarEvent } from "@/lib/schedule";
import {
  buildDay,
  durationText,
  fractionLeft,
  freeMinutes,
  habitStreak,
  heroView,
  leftToday,
  nowNext,
  whatFits,
  withoutItem,
  type DayInput,
} from "./timeline";

// Wednesday 10 June 2026. All times are local, so the tests pass in every time zone.
const at = (hour: number, minute = 0, day = 10) => new Date(2026, 5, day, hour, minute);
const iso = (hour: number, minute = 0, day = 10) => at(hour, minute, day).toISOString();
const NOW = at(16, 22);
const TODAY = "2026-06-10";
const midnightUtc = (day: string) => `${day}T00:00:00+00:00`;

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id,
  title: id,
  status: "todo",
  due_date: null,
  project_id: null,
  ...over,
});
const event = (id: string, start: string, end: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  calendarId: "primary",
  title: id,
  start,
  end,
  allDay: false,
  htmlLink: null,
  location: null,
  ...over,
});
const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  icon: "",
  frequency: "daily",
  target_count: 1,
  created_at: "",
  ...over,
});
const log = (habit_id: string, logged_date: string, count = 1): HabitLog => ({
  id: `${habit_id}-${logged_date}`,
  habit_id,
  user_id: "u",
  logged_date,
  count,
  notes: null,
});
const day = (over: Partial<DayInput> = {}) => buildDay({ now: NOW, tasks: [], ...over });
const titles = (items: { title: string }[]) => items.map((item) => item.title);

describe("nowNext", () => {
  const slot = (title: string, start: number | null, end: number | null, done = false) => ({ title, start, end, done });

  it("finds what is on and what follows", () => {
    const items = [slot("later", 30, 40), slot("on", 0, 10), slot("next", 20, 30)];
    const { now, next } = nowNext(items, 5);
    expect([now?.title, next?.title]).toEqual(["on", "next"]);
  });

  it("takes the one that started last when things overlap", () => {
    const items = [slot("long", 0, 100), slot("short", 40, 60)];
    expect(nowNext(items, 50).now?.title).toBe("short");
    expect(nowNext(items, 60).now?.title).toBe("long");
  });

  it("starts on the minute and ends on the minute", () => {
    const items = [slot("a", 10, 20)];
    expect(nowNext(items, 9)).toMatchObject({ now: null, next: { title: "a" } });
    expect(nowNext(items, 10)).toMatchObject({ now: { title: "a" }, next: null });
    expect(nowNext(items, 20)).toEqual({ now: null, next: null });
  });

  it("skips finished things and things without a time", () => {
    expect(nowNext([slot("done", 0, 100, true), slot("any time", null, null)], 5)).toEqual({ now: null, next: null });
  });
});

describe("buildDay: events", () => {
  it("shows an event that ends at midnight until midnight, and not on the next day", () => {
    const party = event("party", iso(22), iso(0, 0, 11));
    expect(day({ now: at(23, 59), events: [party] }).now?.title).toBe("party");
    const next = day({ now: at(0, 0, 11), events: [party] });
    expect(next.now).toBeNull();
    expect(next.earlier).toEqual([]);
  });

  it("keeps an event that began yesterday on until it is over", () => {
    const night = event("night bus", iso(23, 0, 9), iso(1));
    expect(day({ now: at(0, 30), events: [night] }).now?.title).toBe("night bus");
    expect(titles(day({ now: at(1), events: [night] }).earlier)).toEqual(["night bus"]);
  });

  it("lists all-day events but never as now or next", () => {
    const holiday = event("holiday", TODAY, "2026-06-11", { allDay: true });
    const result = day({ events: [holiday] });
    expect(titles(result.upNext)).toEqual(["holiday"]);
    expect([result.now, result.next]).toEqual([null, null]);
  });

  it("leaves out copies of our own tasks", () => {
    expect(day({ events: [event("[SB] essay", iso(18), iso(19))] }).upNext).toEqual([]);
  });
});

describe("buildDay: tasks", () => {
  it("gives a task its estimate, or half an hour", () => {
    const tasks = [task("a", { due_date: iso(16) }), task("b", { due_date: iso(15, 30), estimated_minutes: 60 })];
    expect(day({ tasks }).now?.title).toBe("a");
    expect(day({ tasks, now: at(16, 30) })).toMatchObject({ now: null });
    expect(titles(day({ tasks, now: at(16, 30) }).overdue)).toEqual(["b", "a"]);
  });

  it("puts each task where it belongs", () => {
    const result = day({
      tasks: [
        task("timed", { due_date: iso(19, 30) }),
        task("due today", { due_date: midnightUtc(TODAY) }),
        task("planned today, due Friday", { due_date: midnightUtc("2026-06-12"), scheduled_for: TODAY }),
        task("due yesterday", { due_date: midnightUtc("2026-06-09") }),
        task("planned on Monday, no deadline", { scheduled_for: "2026-06-08" }),
        task("planned on Monday, due Friday", { due_date: midnightUtc("2026-06-12"), scheduled_for: "2026-06-08" }),
        task("late, but planned for today", { due_date: midnightUtc("2026-06-09"), scheduled_for: TODAY }),
        task("tomorrow", { due_date: midnightUtc("2026-06-11") }),
        task("no date"),
      ],
    });
    expect(titles(result.upNext)).toEqual(["timed"]);
    expect(titles(result.anytime)).toEqual([
      "late, but planned for today",
      "planned today, due Friday",
      "due today",
      "planned on Monday, due Friday",
    ]);
    expect(titles(result.overdue)).toEqual(["planned on Monday, no deadline", "due yesterday"]);
  });

  it("puts the most important picks first", () => {
    const tasks = [
      task("low", { scheduled_for: TODAY, priority: "low" }),
      task("high", { scheduled_for: TODAY, priority: "high" }),
      task("due, high", { due_date: TODAY, priority: "high" }),
    ];
    expect(titles(day({ tasks }).anytime)).toEqual(["high", "low", "due, high"]);
  });

  it("follows a snooze", () => {
    const snoozed = (over: Partial<Task>, now = NOW) => {
      const { upNext, anytime, overdue } = day({ now, tasks: [task("t", over)] });
      return upNext.length ? new Date(upNext[0].start!).getHours() : anytime.length ? "anytime" : overdue.length ? "overdue" : "hidden";
    };
    // Until tomorrow: gone for today, and back the next day.
    const tomorrow = { due_date: midnightUtc(TODAY), snoozed_until: iso(0, 0, 11) };
    expect(snoozed(tomorrow)).toBe("hidden");
    expect(snoozed(tomorrow, at(9, 0, 11))).toBe("anytime");
    // Until this evening: that is its time now, and afterwards it is free again.
    const evening = { due_date: midnightUtc(TODAY), snoozed_until: iso(20) };
    expect(snoozed(evening)).toBe(20);
    expect(snoozed(evening, at(20, 10))).toBe(20);
    expect(snoozed(evening, at(21))).toBe("anytime");
    // A timed task moves to the later of the two.
    expect(snoozed({ due_date: iso(16), snoozed_until: iso(18) })).toBe(18);
    expect(snoozed({ due_date: iso(19), snoozed_until: iso(18) })).toBe(19);
  });

  it("shows what was finished today, in order, and nothing older", () => {
    const tasks = [
      task("second", { status: "done", completed_at: iso(12) }),
      task("first", { status: "done", completed_at: iso(9) }),
      task("yesterday", { status: "done", completed_at: iso(12, 0, 9) }),
      task("unknown", { status: "done" }),
    ];
    expect(titles(day({ tasks, events: [event("class", iso(10), iso(11))] }).earlier)).toEqual(["first", "class", "second"]);
  });
});

describe("buildDay: habits and deadlines", () => {
  it("counts a daily habit until its target, and moves it down when done", () => {
    const habits = [habit("water", { target_count: 2 }), habit("read")];
    const result = day({ habits, logs: [log("water", TODAY), log("read", TODAY)] });
    expect(titles(result.upNext)).toEqual(["water"]);
    expect(titles(result.earlier)).toEqual(["read"]);
  });

  it("asks for a weekly habit once a day until the week is full", () => {
    const gym = habit("gym", { frequency: "weekly", target_count: 2 });
    const monday = log("gym", "2026-06-08");
    expect(titles(day({ habits: [gym], logs: [monday, log("gym", "2026-06-07")] }).upNext)).toEqual(["gym"]);
    expect(titles(day({ habits: [gym], logs: [monday, log("gym", TODAY)] }).earlier)).toEqual(["gym"]);
    const full = day({ habits: [gym], logs: [monday, log("gym", "2026-06-09")] });
    expect([full.upNext, full.earlier]).toEqual([[], []]);
  });

  it("shows study deadlines a few days ahead, late assignments, and each exam once", () => {
    const assignment = (id: string, due_date: string, status = "todo"): Assignment => ({
      id,
      title: id,
      subject_id: "os",
      due_date,
      status,
      priority: "medium",
    });
    const test = (id: string, date: string) => ({
      id,
      title: id,
      subject_id: "os",
      type: "test",
      date,
      max_marks: null,
      obtained_marks: null,
      notes: null,
    });
    const subjects = [
      { id: "os", name: "Operating systems", exam_date: "2026-06-11", color: "" },
      { id: "db", name: "Databases", exam_date: "2026-06-12", color: "" },
    ];
    const { upNext } = day({
      subjects,
      assignments: [
        assignment("lab", TODAY),
        assignment("late", "2026-06-08"),
        assignment("handed in", TODAY, "done"),
        assignment("next month", "2026-07-08"),
      ],
      assessments: [test("Midterm", "2026-06-11"), test("Old quiz", "2026-06-01")],
      habits: [habit("read")],
    });
    expect(titles(upNext)).toEqual(["late", "lab", "read", "Midterm", "Databases exam"]);
  });

  it("orders the timeline by time, then what has none", () => {
    const { upNext } = day({
      tasks: [task("call", { due_date: iso(19, 30) })],
      events: [event("movie", iso(21), iso(23)), event("project call", iso(17), iso(18))],
      habits: [habit("read")],
    });
    expect(titles(upNext)).toEqual(["project call", "call", "movie", "read"]);
  });
});

describe("habitStreak", () => {
  const run = (days: number[]) => habitStreak(habit("h"), days.map((d) => log("h", `2026-06-${String(d).padStart(2, "0")}`)), NOW);
  it("counts today only once it is done, and isn't broken before that", () => {
    expect(run([7, 8, 9])).toBe(3);
    expect(run([7, 8, 9, 10])).toBe(4);
    expect(run([7, 8])).toBe(0);
    expect(run([])).toBe(0);
  });
  it("needs the full target", () => {
    expect(habitStreak(habit("h", { target_count: 2 }), [log("h", TODAY, 1), log("h", "2026-06-09", 2)], NOW)).toBe(1);
  });
});

describe("heroView", () => {
  const timer = (task_id: string | null) => ({ task_id, title: "copied title", started_at: iso(16) });

  it("puts a running timer before everything", () => {
    const today = day({ tasks: [task("essay", { scheduled_for: TODAY })], events: [event("class", iso(16), iso(17))] });
    expect(heroView(today, timer("essay"), NOW)).toMatchObject({ mode: "focus", title: "essay", item: { key: "task:essay" } });
    expect(heroView(today, timer(null), NOW)).toMatchObject({ mode: "focus", title: "copied title", item: null });
    expect(heroView(today, null, NOW)).toMatchObject({ mode: "now", item: { title: "class" } });
  });

  it("counts the free time before the next thing", () => {
    expect(heroView(day({ events: [event("class", iso(17), iso(18))] }), null, NOW)).toEqual({ mode: "free", minutes: 38 });
  });

  it("offers a task when nothing else has a time", () => {
    const tasks = [task("old", { due_date: "2026-06-01" }), task("today", { due_date: TODAY })];
    expect(heroView(day({ tasks }), null, NOW)).toMatchObject({ mode: "pick", item: { title: "today" } });
    expect(heroView(day({ tasks: [tasks[0]] }), null, NOW)).toMatchObject({ mode: "pick", item: { title: "old" } });
  });

  it("tells what is left from all done and from an empty day", () => {
    const habits = [habit("read")];
    expect(heroView(day({ habits }), null, NOW)).toEqual({ mode: "left", count: 1 });
    expect(heroView(day({ habits, logs: [log("read", TODAY)] }), null, NOW)).toEqual({ mode: "done" });
    expect(heroView(day(), null, NOW)).toEqual({ mode: "clear" });
  });
});

describe("the rest of the day", () => {
  const tasks = [
    task("short", { due_date: TODAY, estimated_minutes: 15 }),
    task("long", { due_date: TODAY, estimated_minutes: 90 }),
    task("late", { due_date: "2026-06-01" }),
  ];

  it("finds what fits in a gap", () => {
    expect(titles(whatFits(day({ tasks }), 30))).toEqual(["short", "late"]);
    expect(whatFits(day({ tasks }), 10)).toEqual([]);
  });

  it("counts what is left without events and later deadlines", () => {
    const today = day({ tasks, habits: [habit("read")], events: [event("class", iso(17), iso(18))] });
    expect(leftToday(today)).toBe(4);
    expect(leftToday(withoutItem(today, "task:short"))).toBe(3);
  });

  it("counts free time once where plans overlap", () => {
    const plan = (start: number, end: number) => ({ start: at(start).getTime(), end: at(end).getTime() });
    const free = (...plans: ReturnType<typeof plan>[]) => freeMinutes(plans, at(9).getTime(), at(22).getTime());
    expect(free()).toBe(13 * 60);
    expect(free(plan(12, 14), plan(10, 13), plan(11, 12))).toBe(9 * 60);
    expect(free(plan(8, 10), plan(21, 23))).toBe(11 * 60);
    expect(free(plan(8, 23))).toBe(0);
  });

  it("measures how much is left of an item", () => {
    expect(fractionLeft({ start: 0, end: 100 }, 25)).toBe(0.75);
    expect(fractionLeft({ start: 0, end: 100 }, 200)).toBe(0);
    expect(fractionLeft({ start: null, end: null }, 5)).toBe(1);
  });

  it("writes durations", () => {
    expect([0.4, 45, 60, 65, 119.6].map(durationText)).toEqual(["0 min", "45 min", "1 h", "1 h 5 min", "2 h"]);
  });
});
