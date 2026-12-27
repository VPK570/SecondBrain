import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freeSlots, tasksWithoutTime, timedDueDate } from "./calendarSlots";
import type { Task } from "./queries";
import { isAllDayValue } from "./recurrence";

const realZone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterEach(() => {
  if (realZone === undefined) delete process.env.TZ;
  else process.env.TZ = realZone;
});

/** "28 14:30" in the zone of the test: day of the month and time. */
const at = (text: string) => {
  const [d, time] = text.split(" ");
  const [h, m] = time.split(":").map(Number);
  return new Date(2026, 11, Number(d), h, m).getTime();
};
const text = (moment: number) => {
  const t = new Date(moment);
  return `${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}`;
};
const busy = (...spans: [string, string][]) => spans.map(([start, end]) => ({ start: at(start), end: at(end) }));

describe("freeSlots", () => {
  it("starts at the next quarter and spreads over the day", () => {
    const slots = freeSlots({ busy: [], from: at("28 16:22"), minutes: 30, days: 2 });
    expect(slots.map(text)).toEqual(["28 16:30", "28 17:30", "28 18:30", "29 7:00", "29 8:00", "29 9:00"]);
  });

  it("goes around what is planned, and uses a gap that just fits", () => {
    const slots = freeSlots({
      busy: busy(["28 9:00", "28 10:00"], ["28 10:45", "28 12:00"], ["28 11:00", "28 13:05"]),
      from: at("28 9:10"),
      minutes: 45,
      days: 1,
    });
    expect(slots.map(text)).toEqual(["28 10:00", "28 13:15", "28 14:30"]);
  });

  it("offers only what ends by ten in the evening", () => {
    expect(freeSlots({ busy: [], from: at("28 21:20"), minutes: 30, days: 1 }).map(text)).toEqual(["28 21:30"]);
    expect(freeSlots({ busy: [], from: at("28 21:20"), minutes: 45, days: 1 })).toEqual([]);
    expect(freeSlots({ busy: busy(["28 7:00", "28 22:00"]), from: at("28 6:00"), minutes: 15, days: 1 })).toEqual([]);
  });

  it("isn't stopped by something without a length", () => {
    expect(freeSlots({ busy: busy(["28 9:00", "28 9:00"]), from: at("28 9:00"), minutes: 30, days: 1 }).map(text)[0]).toBe("28 9:00");
  });

  it("keeps to the clock on a day of 23 hours", () => {
    process.env.TZ = "America/New_York";
    const from = new Date(2027, 2, 14, 0, 0).getTime();
    expect(new Date(freeSlots({ busy: [], from, minutes: 30, days: 1 })[0]).getHours()).toBe(7);
  });
});

describe("timedDueDate", () => {
  it("keeps 5:30 am in India a time, not a whole day", () => {
    const value = timedDueDate(at("28 5:30"));
    expect(isAllDayValue(value)).toBe(false);
    expect(text(new Date(value).getTime())).toBe("28 5:30");
    expect(timedDueDate(at("28 5:45"))).toBe("2026-12-28T00:15:00.000Z");
  });
});

describe("tasksWithoutTime", () => {
  const task = (title: string, more: Partial<Task> = {}): Task => ({
    id: title,
    title,
    status: "todo",
    due_date: null,
    project_id: null,
    ...more,
  });

  it("puts what matters for the day first, and leaves out the rest", () => {
    const list = [
      task("next week", { due_date: "2027-01-05T00:00:00+00:00" }),
      task("someday"),
      task("someday, important", { priority: "high" }),
      task("today", { due_date: "2026-12-28T00:00:00+00:00" }),
      task("late", { due_date: "2026-12-20" }),
      task("planned today", { due_date: "2027-01-09", scheduled_for: "2026-12-28", priority: "high" }),
      task("has a time", { due_date: "2026-12-28T10:00:00Z" }),
      task("finished", { status: "done" }),
      task("snoozed", { snoozed_until: "2026-12-29T00:00:00Z" }),
      task("awake again", { snoozed_until: "2026-12-27T00:00:00Z", priority: "low" }),
    ];
    expect(tasksWithoutTime(list, "2026-12-28", at("28 12:00")).map((t) => t.title)).toEqual([
      "late",
      "planned today",
      "today",
      "someday, important",
      "awake again",
      "someday",
      "next week",
    ]);
  });
});
