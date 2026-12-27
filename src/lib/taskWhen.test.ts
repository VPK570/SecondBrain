import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dueDayKey } from "./dates";
import { isAllDayValue, nextDueDate } from "./recurrence";
import {
  clock,
  dayForTime,
  dayInText,
  dayName,
  deadlineInput,
  dueValue,
  isFinishedDate,
  planDay,
  plannedMessage,
  quickDays,
  setDeadline,
  timeOf,
} from "./taskWhen";

const realZone = process.env.TZ;
/** How the database hands back an all-day date. */
const allDay = (day: string) => `${day}T00:00:00+00:00`;

describe.each(["America/New_York", "Asia/Kolkata", "UTC"])("in %s", (zone) => {
  beforeEach(() => {
    process.env.TZ = zone;
  });
  afterEach(() => {
    if (realZone === undefined) delete process.env.TZ;
    else process.env.TZ = realZone;
  });

  // Wednesday 30 December 2026, 4:22 pm.
  const now = () => new Date(2026, 11, 30, 16, 22);

  it("writes a day alone as a day, and a day with a time as that local moment", () => {
    expect(dueValue("2026-12-31", "")).toBe("2026-12-31");
    expect(new Date(dueValue("2026-12-31", "17:15")!).getTime()).toBe(new Date(2026, 11, 31, 17, 15).getTime());
    expect(dueValue("", "17:15")).toBeNull();
  });

  it("gets every time of day back out again, also the one that is midnight UTC", () => {
    for (let half = 0; half < 48; half++) {
      const time = `${String(Math.floor(half / 2)).padStart(2, "0")}:${half % 2 ? "30" : "00"}`;
      const due = dueValue("2026-12-31", time)!;
      expect(isAllDayValue(due)).toBe(false);
      expect([dueDayKey(due), timeOf(due)]).toEqual(["2026-12-31", time]);
    }
  });

  it("shows an all-day deadline without a time", () => {
    expect(deadlineInput({ due_date: allDay("2026-12-31") })).toEqual({ day: "2026-12-31", time: "" });
    expect(deadlineInput({ due_date: null })).toEqual({ day: "", time: "" });
  });

  it("clears a time and keeps the date", () => {
    const task = { due_date: dueValue("2026-12-31", "23:30"), scheduled_for: null };
    expect(setDeadline(task, { ...deadlineInput(task), time: "" })).toEqual({ due_date: "2026-12-31" });
  });

  it("moves a deadline that is too early and keeps its time", () => {
    const patch = planDay({ due_date: dueValue("2026-12-28", "17:00"), scheduled_for: null }, "2026-12-31");
    expect(patch.scheduled_for).toBe("2026-12-31");
    expect(deadlineInput({ due_date: patch.due_date! })).toEqual({ day: "2026-12-31", time: "17:00" });
    expect(planDay({ due_date: allDay("2026-12-28"), scheduled_for: null }, "2026-12-31").due_date).toBe("2026-12-31");
  });

  it("leaves a later deadline alone, so a series keeps its days when one is done early", () => {
    const task = { due_date: allDay("2027-01-04"), scheduled_for: null }; // a Monday
    expect(planDay(task, "2027-01-03")).toEqual({ scheduled_for: "2027-01-03" });
    expect(nextDueDate("weekly:1", task.due_date, new Date(2027, 0, 3, 12))).toBe("2027-01-11");
  });

  it("goes on from the usual day after one of a series was moved later", () => {
    const patch = planDay({ due_date: allDay("2026-12-28"), scheduled_for: null }, "2026-12-30");
    expect(nextDueDate("weekly:1", patch.due_date!, now())).toBe("2027-01-04");
  });

  it("brings a plan back to a deadline that is set before it", () => {
    const task = { due_date: null, scheduled_for: "2027-01-08" };
    expect(setDeadline(task, { day: "2027-01-05", time: "" })).toEqual({ due_date: "2027-01-05", scheduled_for: "2027-01-05" });
    expect(setDeadline(task, { day: "2027-01-09", time: "" })).toEqual({ due_date: "2027-01-09" });
    expect(setDeadline(task, { day: "", time: "" })).toEqual({ due_date: null });
  });

  it("finds a day for a time that has none", () => {
    expect(dayForTime({ scheduled_for: null }, "17:00", now())).toBe("2026-12-30");
    expect(dayForTime({ scheduled_for: null }, "09:00", now())).toBe("2026-12-31");
    expect(dayForTime({ scheduled_for: "2027-01-02" }, "09:00", now())).toBe("2027-01-02");
    expect(dayForTime({ scheduled_for: "2026-12-20" }, "17:00", now())).toBe("2026-12-30");
  });

  it("offers the coming days", () => {
    expect(quickDays(now()).map((d) => d.day)).toEqual(["2026-12-30", "2026-12-31", "2027-01-02", "2027-01-04"]);
    const from = (day: number) => quickDays(new Date(2027, 0, day)).map((d) => d.day.slice(8));
    expect(from(1)).toEqual(["01", "02", "02", "04"]); // Friday
    expect(from(2)).toEqual(["02", "03", "09", "04"]); // Saturday
    expect(from(3)).toEqual(["03", "04", "09", "04"]); // Sunday
    expect(from(4)).toEqual(["04", "05", "09", "11"]); // Monday
  });

  it("names days and times", () => {
    expect(["2026-12-29", "2026-12-30", "2026-12-31", "2026-12-28", "2027-01-02"].map((d) => dayName(d, now()))).toEqual([
      "Yesterday",
      "Today",
      "Tomorrow",
      "Mon 28 Dec",
      "Sat 2 Jan 2027",
    ]);
    expect([dayInText("2026-12-31", now()), dayInText("2026-12-28", now())]).toEqual(["tomorrow", "Mon 28 Dec"]);
    expect([0, 9, 12, 17].map((h) => clock(new Date(2026, 0, 1, h, 5)))).toEqual(["12:05 am", "9:05 am", "12:05 pm", "5:05 pm"]);
  });

  it("only mentions a deadline that moved while it still counted", () => {
    const say = (due: string | null, day: string) => {
      const task = { due_date: due, scheduled_for: null };
      return plannedMessage(task, planDay(task, day), now());
    };
    expect(say(null, "2026-12-31")).toBe("Planned for tomorrow");
    expect(say(allDay("2026-12-28"), "2026-12-31")).toBe("Planned for tomorrow");
    expect(say(allDay("2026-12-30"), "2026-12-31")).toBe("Planned for tomorrow. The deadline moved too.");
  });
});

it("waits for a whole year while a date is typed", () => {
  expect(["", "0002-12-31", "0202-12-31", "2026-12-31"].map(isFinishedDate)).toEqual([true, false, false, true]);
});
