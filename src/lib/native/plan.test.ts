import { describe, expect, it } from "vitest";
import { ALL_HABITS_ID, planHabits, planLine, planNow, planReminders, type PlanInput, type PlanTask } from "./plan";

// All times are local, so the tests pass in every time zone.
const at = (hour: number, minute = 0, day = 10) => new Date(2026, 5, day, hour, minute);
const iso = (hour: number, minute = 0, day = 10) => at(hour, minute, day).toISOString();
const NOW = at(12, 1);

const task = (over: Partial<PlanTask> = {}): PlanTask => ({
  id: "t1",
  title: "Problem set",
  status: "todo",
  due_date: iso(15, 7),
  ...over,
});
const event = (over = {}) => ({ id: "e1", title: "Project call", start: iso(16, 7), end: iso(17, 7), allDay: false, ...over });
const habit = (id: string, over = {}) => ({ id, name: id.toUpperCase(), frequency: "daily", target_count: 1, ...over });
const input = (over: Partial<PlanInput> = {}): PlanInput => ({ now: NOW, tasks: [], ...over });

describe("planReminders", () => {
  it("rings at a task's time", () => {
    expect(planReminders(input({ tasks: [task()] }))).toEqual([
      { id: "t1", kind: "task", title: "Problem set", at: at(15, 7).getTime() },
    ]);
  });

  it("rings 10 minutes before an event and names its time", () => {
    const [r] = planReminders(input({ events: [event()] }));
    expect(r).toMatchObject({ id: "e1", kind: "event", at: at(15, 57).getTime() });
    expect(r.title).toMatch(/^Project call, .*07/);
  });

  it("uses the chosen lead times", () => {
    const list = planReminders(
      input({ tasks: [task()], events: [event()], settings: { taskLeadMinutes: 5, eventLeadMinutes: 0 } })
    );
    expect(list.map((r) => r.at)).toEqual([at(15, 2).getTime(), at(16, 7).getTime()]);
  });

  it("skips finished tasks, tasks without a time and all-day dates", () => {
    const tasks = [
      task({ status: "done" }),
      task({ due_date: null }),
      task({ due_date: "2026-06-10" }),
      task({ due_date: "2026-06-11T00:00:00+00:00" }),
      task({ due_date: "not a date" }),
    ];
    expect(planReminders(input({ tasks }))).toEqual([]);
  });

  it("skips all-day events, events that are over and copies of our own tasks", () => {
    const events = [
      event({ allDay: true, start: "2026-06-10", end: "2026-06-11" }),
      event({ start: iso(9), end: iso(10) }),
      event({ title: "[SB] Problem set" }),
    ];
    expect(planReminders(input({ events }))).toEqual([]);
  });

  it("rings when a snooze ends instead of at the old time", () => {
    const snoozed = (due: string | null, until: string) =>
      planReminders(input({ tasks: [task({ due_date: due, snoozed_until: until })] })).map((r) => r.at);
    expect(snoozed(iso(11), iso(12, 11))).toEqual([at(12, 11).getTime()]);
    expect(snoozed(iso(12, 30), iso(18, 7))).toEqual([at(18, 7).getTime()]);
    expect(snoozed(null, iso(18, 7))).toEqual([at(18, 7).getTime()]);
    // The task's own time comes later than the snooze.
    expect(snoozed(iso(15, 7), iso(13))).toEqual([at(15, 7).getTime()]);
  });

  it("does not ring at midnight for a task snoozed to a day", () => {
    const tasks = [task({ due_date: iso(11), snoozed_until: iso(0, 0, 11) }), task({ due_date: iso(11), snoozed_until: "2026-06-11" })];
    expect(planReminders(input({ tasks }))).toEqual([]);
  });

  it("keeps open items for a day after their time, so the phone keeps their notification", () => {
    const tasks = [task({ id: "recent", due_date: iso(11, 30) }), task({ id: "old", due_date: iso(9, 5, 9) })];
    expect(planReminders(input({ tasks })).map((r) => r.id)).toEqual(["recent"]);
    // It started five minutes ago and is still on.
    expect(planReminders(input({ events: [event({ start: iso(11, 56), end: iso(13) })] }))).toHaveLength(1);
  });

  it("marks high priority as important", () => {
    const list = planReminders(input({ tasks: [task({ priority: "high" }), task({ id: "t2", priority: "low", due_date: iso(16, 1) })] }));
    expect(list.map((r) => r.important)).toEqual([true, undefined]);
  });

  it("stays silent in quiet hours, also across midnight", () => {
    const tasks = [task({ id: "late", due_date: iso(23, 15) }), task({ id: "early", due_date: iso(6, 15, 11) }), task({ id: "day" })];
    const settings = { quietStart: "22:00", quietEnd: "07:00" };
    expect(planReminders(input({ tasks, settings })).map((r) => r.id)).toEqual(["day"]);
  });

  it("sorts by time", () => {
    const tasks = [task({ id: "b", due_date: iso(18, 1) }), task({ id: "a", due_date: iso(13, 1) })];
    expect(planReminders(input({ tasks })).map((r) => r.id)).toEqual(["a", "b"]);
  });

  describe("habits", () => {
    const habits = [habit("water"), habit("read"), habit("gym", { frequency: "weekly" })];
    const log = (habit_id: string, count = 1) => ({ habit_id, logged_date: "2026-06-10", count });

    it("sends one reminder a day for all open daily habits, a week ahead", () => {
      const list = planReminders(input({ habits }));
      expect(list).toHaveLength(7);
      expect(list[0]).toEqual({
        id: ALL_HABITS_ID,
        kind: "habit",
        title: "2 habits left: WATER, READ",
        at: at(20).getTime(),
      });
      expect(list[6].at).toBe(at(20, 0, 16).getTime());
    });

    it("names the habit when one is left, and says nothing today when all are done", () => {
      expect(planReminders(input({ habits, habitLogs: [log("water")] }))[0]).toMatchObject({ id: "read", title: "READ" });
      const list = planReminders(input({ habits, habitLogs: [log("water"), log("read")] }));
      expect(list[0].at).toBe(at(20, 0, 11).getTime());
    });

    it("counts a habit as open until its target is reached", () => {
      const twice = [habit("water", { target_count: 2 })];
      expect(planReminders(input({ habits: twice, habitLogs: [log("water")] }))[0].at).toBe(at(20).getTime());
      expect(planReminders(input({ habits: twice, habitLogs: [log("water"), log("water")] }))[0].at).toBe(at(20, 0, 11).getTime());
    });

    it("uses the chosen time, and null turns it off", () => {
      expect(planReminders(input({ habits, settings: { habitTime: "21:30:00" } }))[0].at).toBe(at(21, 30).getTime());
      expect(planReminders(input({ habits, settings: { habitTime: null } }))).toEqual([]);
    });
  });
});

describe("planNow and planLine", () => {
  it("shows what is on, how long it lasts and what comes next", () => {
    const now = planNow(input({ tasks: [task({ due_date: iso(12), estimated_minutes: 45 })], events: [event()] }));
    expect(now).toMatchObject({
      taskId: "t1",
      title: "Problem set",
      startsAt: at(12).getTime(),
      endsAt: at(12, 45).getTime(),
    });
    expect(now?.next).toMatch(/^Project call, /);
  });

  it("shows the next thing when nothing is on, and gives an event no task buttons", () => {
    const now = planNow(input({ events: [event()] }));
    expect(now).toEqual({ title: "Project call", startsAt: at(16, 7).getTime(), endsAt: at(17, 7).getTime() });
  });

  it("is empty when the day is over or everything is done or snoozed", () => {
    const tasks = [
      task({ status: "done" }),
      task({ due_date: iso(9) }),
      task({ due_date: iso(9, 0, 11) }),
      task({ snoozed_until: iso(14) }),
      task({ due_date: "2026-06-10" }),
    ];
    expect(planNow(input({ tasks }))).toBeNull();
    expect(planLine(input({ tasks }))).toEqual([]);
  });

  it("continues with the rest of the day", () => {
    const tasks = [task({ id: "a", title: "A", due_date: iso(12) }), task({ id: "b", title: "B", due_date: iso(18, 1) })];
    const line = planLine(input({ tasks, events: [event()] }));
    expect(line.map((b) => b.title)).toEqual(["A", "Project call", "B"]);
    expect(line[2].next).toBeUndefined();
  });

  it("follows the one that started last when things overlap", () => {
    const events = [
      event({ id: "long", title: "Long", start: iso(10), end: iso(14) }),
      event({ id: "short", title: "Short", start: iso(11, 30), end: iso(12, 30) }),
      event({ id: "soon", title: "Soon", start: iso(12, 15), end: iso(13) }),
    ];
    const line = planLine(input({ events }));
    expect(line.map((b) => b.title)).toEqual(["Short", "Soon"]);
    expect(line[0].endsAt).toBe(at(12, 15).getTime());
  });

  it("puts a running timer first and does not show its task twice", () => {
    const line = planLine(
      input({
        tasks: [task({ due_date: iso(12) }), task({ id: "t2", title: "Gym", due_date: iso(18, 1) })],
        timer: { taskId: "t1", title: "Problem set", startedAt: at(11, 50).getTime() },
      })
    );
    expect(line[0]).toMatchObject({ taskId: "t1", timer: true, startsAt: at(11, 50).getTime() });
    expect(line[0].endsAt).toBeUndefined();
    expect(line[0].next).toMatch(/^Gym, /);
    expect(line.map((b) => b.title)).toEqual(["Problem set", "Gym"]);
  });
});

describe("planHabits", () => {
  it("counts daily habits and lists what is left", () => {
    const habits = [habit("water"), habit("read"), habit("gym", { frequency: "weekly" })];
    const habitLogs = [
      { habit_id: "water", logged_date: "2026-06-10", count: 1 },
      { habit_id: "read", logged_date: "2026-06-09", count: 1 },
    ];
    expect(planHabits(input({ habits, habitLogs }))).toEqual({ done: 1, total: 2, names: ["READ"] });
    expect(planHabits(input())).toEqual({ done: 0, total: 0, names: [] });
  });
});
