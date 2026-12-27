import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  draftChanges,
  draftMinutes,
  draftOf,
  draftProblem,
  draftTimes,
  moveStart,
  newDraft,
  setAllDay,
  setMinutes,
} from "./calendarDraft";
import type { CalendarItem } from "./calendarEvent";

const realZone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterEach(() => {
  if (realZone === undefined) delete process.env.TZ;
  else process.env.TZ = realZone;
});

const call: CalendarItem = {
  id: "e1",
  calendarId: "primary",
  title: "Project call",
  start: "2026-12-28T17:15:00+05:30",
  end: "2026-12-28T17:45:00+05:30",
  allDay: false,
  htmlLink: null,
  location: null,
};
const trip: CalendarItem = { ...call, start: "2026-12-28", end: "2026-12-31", allDay: true };

describe("the event form", () => {
  it("shows a timed event in local time and saves the same moments", () => {
    const draft = draftOf(call);
    expect(draft).toMatchObject({ startDay: "2026-12-28", startTime: "17:15", endDay: "2026-12-28", endTime: "17:45" });
    expect(draftTimes(draft)).toEqual({ start: "2026-12-28T11:45:00.000Z", end: "2026-12-28T12:15:00.000Z", allDay: false });
  });

  it("shows the last day of an all-day event, and saves the day after it", () => {
    const draft = draftOf(trip);
    expect(draft).toMatchObject({ startDay: "2026-12-28", endDay: "2026-12-30" });
    expect(draftTimes(draft)).toEqual({ start: "2026-12-28", end: "2026-12-31", allDay: true });
  });

  it("keeps the length when the start moves", () => {
    expect(moveStart(draftOf(call), { startTime: "23:45" })).toMatchObject({ endDay: "2026-12-29", endTime: "00:15" });
    expect(moveStart(draftOf(trip), { startDay: "2027-01-30" })).toMatchObject({ endDay: "2027-02-01" });
    // A cleared field comes in empty. It must not break the rest.
    expect(moveStart(draftOf(call), { startDay: "" })).toEqual(draftOf(call));
  });

  it("changes the length and back to all day", () => {
    const draft = setMinutes(newDraft(new Date(2026, 11, 28, 9).getTime(), 30), 90);
    expect(draft).toMatchObject({ startTime: "09:00", endTime: "10:30" });
    expect(draftMinutes(draft)).toBe(90);
    expect(draftTimes(setAllDay(draft, true))).toEqual({ start: "2026-12-28", end: "2026-12-29", allDay: true });
    expect(setAllDay({ ...draftOf(trip), endDay: "2026-12-28", endTime: "08:00" }, false).endTime).toBe("10:00");
  });

  it("says what is wrong", () => {
    const draft = draftOf(call);
    expect(draftProblem(draft)).toBeNull();
    expect(draftProblem({ ...draft, title: " " })?.field).toBe("title");
    expect(draftProblem({ ...draft, endTime: "17:15" })?.field).toBe("end");
    expect(draftProblem({ ...draftOf(trip), endDay: "2026-12-27" })?.field).toBe("end");
    expect(draftProblem({ ...draftOf(trip), endDay: "2026-12-28" })).toBeNull();
  });

  it("sends only what changed", () => {
    expect(draftChanges(call, draftOf(call))).toBeNull();
    expect(draftChanges(trip, draftOf(trip))).toBeNull();
    expect(draftChanges(call, { ...draftOf(call), title: "Standup " })).toEqual({ title: "Standup" });
    expect(draftChanges(call, setMinutes(draftOf(call), 60))).toEqual({
      start: "2026-12-28T11:45:00.000Z",
      end: "2026-12-28T12:45:00.000Z",
      allDay: false,
    });
    expect(draftChanges(call, { ...draftOf(call), calendarId: "work" })).toEqual({ calendarId: "work" });
  });

  it("has a real length across a clock change", () => {
    process.env.TZ = "America/New_York";
    // The clock jumps from 2:00 to 3:00, so this is one hour, not two.
    const draft = setMinutes(newDraft(new Date(2027, 2, 14, 1, 30).getTime(), 30), 60);
    expect(draft).toMatchObject({ startTime: "01:30", endTime: "03:30" });
    expect(draftMinutes(draft)).toBe(60);
  });
});
