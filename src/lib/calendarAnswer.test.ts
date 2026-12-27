import { describe, expect, it } from "vitest";
import { answerFrom, type CalendarAnswer } from "./calendarAnswer";
import type { CalendarItem } from "./calendarEvent";

const allDay = (id: string, start: string, end: string) => ({ id, title: id, start, end, allDay: true }) as CalendarItem;
const answer = (day: string, days: number, ...events: CalendarItem[]): CalendarAnswer => ({
  connected: true,
  day,
  days,
  events,
  calendars: [],
});

describe("answerFrom", () => {
  const month = answer(
    "2026-12-28",
    42,
    allDay("exam", "2027-01-05", "2027-01-06"),
    allDay("fair", "2027-01-20", "2027-01-22")
  );

  it("finds the days in a longer stretch, with only their events", () => {
    const found = answerFrom([month], "2027-01-04", 7)!;
    expect(found).toMatchObject({ connected: true, day: "2027-01-04", days: 7 });
    expect(found.events.map((event) => event.id)).toEqual(["exam"]);
  });

  it("prefers the stretch that reaches the furthest", () => {
    const week = answer("2027-01-03", 7);
    expect(answerFrom([week, month], "2027-01-04", 7)!.events).toHaveLength(1);
    expect(answerFrom([month, week], "2027-01-04", 7)!.events).toHaveLength(1);
  });

  it("knows nothing about days nobody asked for", () => {
    expect(answerFrom([], "2027-01-04", 1)).toBeUndefined();
    expect(answerFrom([month], "2027-02-08", 1)).toBeUndefined();
    expect(answerFrom([month], "2026-12-27", 7)).toBeUndefined();
  });
});
