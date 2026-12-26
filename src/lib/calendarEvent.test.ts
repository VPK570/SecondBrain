import { describe, expect, it } from "vitest";
import { taskEvent } from "./calendarEvent";

describe("taskEvent", () => {
  it.each(["2026-01-31", "2026-01-31T00:00:00+00:00", "2026-01-31T00:00:00.000Z"])("makes %s one whole day", (due) => {
    const event = taskEvent("Pay rent", due);
    expect(event.summary).toBe("[SB] Pay rent");
    expect(event.start).toMatchObject({ date: "2026-01-31", dateTime: null });
    // Google's end is exclusive.
    expect(event.end).toMatchObject({ date: "2026-02-01", dateTime: null });
  });

  it("gives a timed task an hour, and clears an old all-day date", () => {
    const event = taskEvent("Call", "2026-01-15T23:30:00+05:30");
    expect(event.start).toEqual({ date: null, dateTime: "2026-01-15T18:00:00.000Z", timeZone: "UTC" });
    expect(event.end).toEqual({ date: null, dateTime: "2026-01-15T19:00:00.000Z", timeZone: "UTC" });
  });
});
