import { describe, expect, it } from "vitest";
import { dedupeEvents, eventOnDay, normalizeEvent, type CalendarEvent } from "./schedule";

function ev(partial: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: "e1",
    calendarId: "primary",
    title: "Event",
    start: "2026-03-10",
    end: "2026-03-11",
    allDay: true,
    htmlLink: null,
    location: null,
    ...partial,
  };
}

// Local wall-clock time → ISO, so tests hold in any TZ.
const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();

describe("normalizeEvent", () => {
  it("reads all-day events", () => {
    expect(normalizeEvent({ id: "a", summary: "Trip", start: { date: "2026-03-10" }, end: { date: "2026-03-12" } }, "primary"))
      .toMatchObject({ id: "a", allDay: true, start: "2026-03-10", end: "2026-03-12", title: "Trip" });
  });
  it("reads timed events", () => {
    const e = normalizeEvent(
      { id: "b", start: { dateTime: "2026-03-10T09:00:00+05:30" }, end: { dateTime: "2026-03-10T10:00:00+05:30" } },
      "work"
    );
    expect(e).toMatchObject({ allDay: false, calendarId: "work", title: "(No title)" });
  });
  it("drops cancelled and malformed events", () => {
    expect(normalizeEvent({ id: "c", status: "cancelled", start: { date: "2026-03-10" } }, "p")).toBeNull();
    expect(normalizeEvent({ id: "d" }, "p")).toBeNull();
    expect(normalizeEvent({ start: { date: "2026-03-10" } }, "p")).toBeNull();
  });
});

describe("dedupeEvents", () => {
  it("removes events mirrored from tasks by id or [SB] prefix, and repeats", () => {
    const out = dedupeEvents(
      [ev({ id: "x" }), ev({ id: "task-ev" }), ev({ id: "y", title: "[SB] Pay rent" }), ev({ id: "x", calendarId: "other" })],
      ["task-ev"]
    );
    expect(out.map((e) => e.id)).toEqual(["x"]);
  });
});

describe("eventOnDay", () => {
  it("treats all-day end as exclusive", () => {
    const e = ev({ start: "2026-03-10", end: "2026-03-12" });
    expect(eventOnDay(e, "2026-03-09")).toBe(false);
    expect(eventOnDay(e, "2026-03-10")).toBe(true);
    expect(eventOnDay(e, "2026-03-11")).toBe(true);
    expect(eventOnDay(e, "2026-03-12")).toBe(false);
  });
  it("handles a missing all-day end as one day", () => {
    expect(eventOnDay(ev({ start: "2026-03-10", end: "2026-03-10" }), "2026-03-10")).toBe(true);
  });
  it("uses local days for timed events, including ones crossing midnight", () => {
    const late = ev({ allDay: false, start: at(2026, 3, 10, 23), end: at(2026, 3, 11, 1) });
    expect(eventOnDay(late, "2026-03-10")).toBe(true);
    expect(eventOnDay(late, "2026-03-11")).toBe(true);
    expect(eventOnDay(late, "2026-03-12")).toBe(false);
  });
  it("does not count an event ending exactly at midnight on the next day", () => {
    const e = ev({ allDay: false, start: at(2026, 3, 10, 22), end: at(2026, 3, 11, 0) });
    expect(eventOnDay(e, "2026-03-11")).toBe(false);
  });
  it("counts zero-length events by their start", () => {
    const e = ev({ allDay: false, start: at(2026, 3, 10, 0), end: at(2026, 3, 10, 0) });
    expect(eventOnDay(e, "2026-03-10")).toBe(true);
    expect(eventOnDay(e, "2026-03-09")).toBe(false);
  });
});
