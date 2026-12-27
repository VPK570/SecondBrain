import { describe, expect, it } from "vitest";
import { dayKey } from "@/lib/dates";
import { isAllDayValue } from "@/lib/recurrence";
import { at, context, NOW, task } from "./fixtures";
import { moveEventTo, moveTaskTo, nextEvents, taskWhen } from "./things";

const [call] = context().events;

describe("moveTaskTo", () => {
  it("keeps the time when only the day changes", () => {
    expect(moveTaskTo(task("a", "Gym", at(0, 18)), { day: "2027-01-01", minutes: null }, NOW)).toEqual({ due_date: at(2, 18) });
    expect(moveTaskTo(task("a", "Essay", "2026-12-31"), { day: "2027-01-01", minutes: null }, NOW)).toEqual({ due_date: "2027-01-01" });
  });
  it("keeps the day when only the time changes, unless that has passed", () => {
    expect(moveTaskTo(task("a", "Essay", "2027-01-02T00:00:00+00:00"), { day: null, minutes: 600 }, NOW)).toEqual({ due_date: at(3, 10) });
    expect(moveTaskTo(task("a", "Gym", at(0, 18)), { day: null, minutes: 600 }, NOW)).toEqual({ due_date: at(1, 10) });
    expect(moveTaskTo(task("a", "Late", "2026-12-20"), { day: null, minutes: 1140 }, NOW)).toEqual({ due_date: at(0, 19) });
  });
  it("keeps a time that falls on midnight in London", () => {
    // 5:30 am in India. The clock where the test runs decides which minute that is.
    const midnight = new Date(Date.UTC(2027, 0, 1));
    const minutes = midnight.getHours() * 60 + midnight.getMinutes();
    const { due_date } = moveTaskTo(task("a", "Run", "2026-12-31"), { day: dayKey(midnight), minutes }, NOW);
    expect(isAllDayValue(due_date!)).toBe(false);
    expect(taskWhen({ due_date: due_date!, scheduled_for: null })).toEqual({ day: dayKey(midnight), minutes });
  });
  it("leaves a deadline alone when the plan for the day moves", () => {
    const essay = task("a", "Essay", "2027-01-02", { scheduled_for: "2026-12-30" });
    expect(moveTaskTo(essay, { day: "2026-12-31", minutes: null }, NOW)).toEqual({ scheduled_for: "2026-12-31" });
    expect(moveTaskTo(essay, { day: "2027-01-05", minutes: null }, NOW)).toEqual({ due_date: "2027-01-05", scheduled_for: "2027-01-05" });
    expect(taskWhen(essay)).toEqual({ day: "2026-12-30", minutes: null });
  });
});

describe("events", () => {
  it("keep their length when they move", () => {
    expect(moveEventTo(call, { day: "2027-01-01", minutes: null }, NOW)).toEqual({ start: at(2, 17, 15), end: at(2, 18), allDay: false });
    const trip = { ...call, allDay: true, start: "2026-12-31", end: "2027-01-03" };
    expect(moveEventTo(trip, { day: "2027-01-31", minutes: null }, NOW)).toEqual({ start: "2027-01-31", end: "2027-02-03", allDay: true });
  });
  it("of a weekly class, only the next one counts", () => {
    const again = { ...call, id: "later", start: at(7, 17, 15), end: at(7, 18) };
    const over = { ...call, id: "over", start: at(0, 9), end: at(0, 10) };
    expect(nextEvents(context({ events: [again, over, call] })).map((e) => e.id)).toEqual(["call"]);
  });
});
