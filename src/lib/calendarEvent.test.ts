import { describe, expect, it } from "vitest";
import { googleTimes, isRealDay, shiftDay, taskEvent, toCalendarItem } from "./calendarEvent";

describe("taskEvent", () => {
  it.each(["2026-01-31", "2026-01-31T00:00:00+00:00", "2026-01-31T00:00:00.000Z"])("makes %s one whole day", (due) => {
    const event = taskEvent("Pay rent", due);
    expect(event.summary).toBe("[SB] Pay rent");
    expect(event.start).toMatchObject({ date: "2026-01-31", dateTime: null });
    // Google's end is exclusive.
    expect(event.end).toMatchObject({ date: "2026-02-01", dateTime: null });
  });

  it("gives a timed task its estimate, and clears an old all-day date", () => {
    const event = taskEvent("Call", "2026-01-15T23:30:00+05:30", { minutes: 60 });
    expect(event.start).toEqual({ date: null, dateTime: "2026-01-15T18:00:00.000Z", timeZone: "UTC" });
    expect(event.end).toEqual({ date: null, dateTime: "2026-01-15T19:00:00.000Z", timeZone: "UTC" });
    [undefined, null, 0, -5, 99_999].forEach((minutes) =>
      expect(taskEvent("Call", "2026-01-15T18:00:00Z", { minutes }).end).toMatchObject({ dateTime: "2026-01-15T18:30:00.000Z" })
    );
  });

  it("stays silent when the phone does the reminding", () => {
    ["2026-01-31", "2026-01-31T10:00:00Z"].forEach((due) => {
      expect(taskEvent("Call", due).reminders?.overrides).toHaveLength(1);
      expect(taskEvent("Call", due, { quiet: true }).reminders).toEqual({ useDefault: false, overrides: [] });
    });
  });
});

describe("shiftDay", () => {
  it.each([
    ["2026-02-28", 1, "2026-03-01"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2027-01-01", -1, "2026-12-31"],
    ["2026-03-08", 7, "2026-03-15"],
  ])("%s %i", (day, n, expected) => expect(shiftDay(day, n)).toBe(expected));
});

describe("isRealDay", () => {
  it("knows which days exist", () => {
    expect(isRealDay("2028-02-29")).toBe(true);
    for (const day of ["2026-02-29", "2026-13-01", "2026-04-31", "2026-1-1", "1899-01-01", "", null, 5]) {
      expect(isRealDay(day)).toBe(false);
    }
  });
});

describe("googleTimes", () => {
  it("clears the kind that is not used", () => {
    expect(googleTimes({ start: "2026-01-31", end: "2026-02-02", allDay: true })).toEqual({
      start: { date: "2026-01-31", dateTime: null, timeZone: null },
      end: { date: "2026-02-02", dateTime: null, timeZone: null },
    });
    // No time zone here: patching must not replace the event's own.
    expect(googleTimes({ start: "2026-01-31T10:00:00+05:30", end: "2026-01-31T11:00:00+05:30", allDay: false })).toEqual({
      start: { date: null, dateTime: "2026-01-31T04:30:00.000Z" },
      end: { date: null, dateTime: "2026-01-31T05:30:00.000Z" },
    });
  });
});

describe("toCalendarItem", () => {
  const raw = {
    id: "e1",
    summary: "Lab",
    start: { dateTime: "2026-01-15T10:00:00+05:30" },
    end: { dateTime: "2026-01-15T11:00:00+05:30" },
    organizer: { self: true },
  };
  const lock = (extra: object, role = "owner") => toCalendarItem({ ...raw, ...extra }, "primary", role)?.lock;

  it("leaves the user's own events open", () => {
    expect(toCalendarItem(raw, "primary", "owner")).toEqual({
      id: "e1",
      calendarId: "primary",
      title: "Lab",
      start: raw.start.dateTime,
      end: raw.end.dateTime,
      allDay: false,
      htmlLink: null,
      location: null,
    });
    expect(lock({}, "writer")).toBeUndefined();
  });

  it("says why the others can't be changed", () => {
    expect(lock({}, "reader")).toBe("read-only");
    expect(lock({}, "freeBusyReader")).toBe("read-only");
    expect(lock({ organizer: { email: "prof@example.com" } })).toBe("invited");
    expect(lock({ organizer: { email: "prof@example.com" }, guestsCanModify: true })).toBeUndefined();
    expect(lock({ eventType: "birthday" })).toBe("google");
    expect(lock({ eventType: "default" })).toBeUndefined();
  });

  it("marks repeating events and ones with guests", () => {
    expect(toCalendarItem({ ...raw, recurringEventId: "e" }, "primary", "owner")).toMatchObject({ repeats: true });
    expect(toCalendarItem({ ...raw, attendees: [{ self: true }] }, "primary", "owner")?.guests).toBeUndefined();
    expect(toCalendarItem({ ...raw, attendees: [{ self: true }, {}] }, "primary", "owner")?.guests).toBe(true);
  });

  it("drops cancelled events", () => {
    expect(toCalendarItem({ ...raw, status: "cancelled" }, "primary", "owner")).toBeNull();
  });
});
