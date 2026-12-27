import { describe, expect, it } from "vitest";
import { googleFailure, MAX_TITLE, readCreate, readDelete, readTimes, readUpdate } from "./calendarRequest";

const timed = { start: "2026-12-27T17:15:00+05:30", end: "2026-12-27T18:15:00+05:30", allDay: false };
const wholeDay = { start: "2026-12-27", end: "2026-12-28", allDay: true };
const BAD_TIMES = { ok: false, error: "bad_times" };

describe("readTimes", () => {
  it("reads moments and whole days", () => {
    expect(readTimes(timed)).toEqual({
      ok: true,
      value: { start: "2026-12-27T11:45:00.000Z", end: "2026-12-27T12:45:00.000Z", allDay: false },
    });
    expect(readTimes(wholeDay)).toEqual({ ok: true, value: wholeDay });
  });

  it.each([
    ["an end before the start", { ...timed, end: "2026-12-27T17:00:00+05:30" }],
    ["no length", { ...timed, end: timed.start }],
    // All-day ends are exclusive, so the same day twice is no day at all.
    ["an all-day end on its start", { ...wholeDay, end: wholeDay.start }],
    ["a day without a time", { ...timed, start: "2026-12-27" }],
    ["a time with no zone", { ...timed, start: "2026-12-27T17:15:00" }],
    ["a day that does not exist", { ...timed, start: "2026-02-30T17:15:00Z" }],
    ["an hour that does not exist", { ...timed, start: "2026-12-27T25:15:00Z" }],
    ["a time in an all-day event", { ...timed, allDay: true }],
    ["no all-day answer", { start: timed.start, end: timed.end }],
    ["a missing end", { start: timed.start, allDay: false }],
    ["numbers", { start: 1, end: 2, allDay: false }],
  ])("refuses %s", (_name, input) => expect(readTimes(input)).toEqual(BAD_TIMES));
});

describe("readCreate", () => {
  it("trims the name and uses the main calendar", () => {
    expect(readCreate({ title: "  Project call ", ...timed })).toMatchObject({
      ok: true,
      value: { title: "Project call", calendarId: "primary" },
    });
    const id = "en.indian#holiday@group.v.calendar.google.com";
    expect(readCreate({ title: "x", ...timed, calendarId: id })).toMatchObject({ value: { calendarId: id } });
  });

  it("refuses bad input", () => {
    const code = (body: unknown) => (readCreate(body) as { error?: string }).error;
    expect(code(null)).toBe("bad_request");
    expect(code([])).toBe("bad_request");
    expect(code({ ...timed, title: "  " })).toBe("bad_title");
    expect(code({ ...timed, title: 5 })).toBe("bad_title");
    expect(code({ ...timed, title: "a".repeat(MAX_TITLE + 1) })).toBe("bad_title");
    expect(code({ ...timed, title: "[sb] sneaky" })).toBe("reserved_title");
    expect(code({ ...timed, title: "x", calendarId: "a/b" })).toBe("bad_request");
    expect(code({ ...timed, title: "x", calendarId: "" })).toBe("bad_request");
    expect(code({ title: "x" })).toBe("bad_times");
  });
});

describe("readUpdate", () => {
  const ref = { id: "e1_20261227T114500Z", calendarId: "primary" };

  it("keeps only what is asked for", () => {
    expect(readUpdate({ ...ref, title: "New" })).toEqual({ ok: true, value: { ...ref, notifyGuests: false, title: "New" } });
    expect(readUpdate({ ...ref, ...wholeDay })).toMatchObject({ value: { times: wholeDay } });
    expect(readUpdate({ ...ref, moveTo: "work@example.com" })).toMatchObject({ value: { moveTo: "work@example.com" } });
  });

  it("emails guests only on a plain yes", () => {
    expect(readUpdate({ ...ref, title: "x", notifyGuests: true })).toMatchObject({ value: { notifyGuests: true } });
    expect(readUpdate({ ...ref, title: "x", notifyGuests: "yes" })).toMatchObject({ value: { notifyGuests: false } });
  });

  it("refuses half a time, no change and missing ids", () => {
    expect(readUpdate({ ...ref, start: timed.start })).toEqual(BAD_TIMES);
    expect(readUpdate({ ...ref, allDay: true })).toEqual(BAD_TIMES);
    for (const body of [ref, { ...ref, moveTo: "primary" }, { id: "e1", title: "x" }, { calendarId: "primary", title: "x" }, null]) {
      expect(readUpdate(body)).toEqual({ ok: false, error: "bad_request" });
    }
  });
});

describe("readDelete", () => {
  it("reads the address", () => {
    expect(readDelete(new URLSearchParams("id=e1&calendarId=primary&notifyGuests=true"))).toEqual({
      ok: true,
      value: { id: "e1", calendarId: "primary", notifyGuests: true },
    });
    expect(readDelete(new URLSearchParams("id=e1"))).toEqual({ ok: false, error: "bad_request" });
  });
});

describe("googleFailure", () => {
  const google = (status: number, reason?: string) => ({
    message: "secret detail",
    response: { status, data: { error: { message: "secret detail", errors: reason ? [{ reason }] : [] } } },
  });

  it.each([
    [google(403, "requiredAccessLevel"), 403, "read_only"],
    [google(403, "forbiddenForNonOrganizer"), 403, "invited"],
    [google(403, "insufficientPermissions"), 403, "needs_reconnect"],
    [google(403, "rateLimitExceeded"), 429, "busy"],
    [google(403), 403, "read_only"],
    [google(404, "notFound"), 404, "event_gone"],
    [google(410, "deleted"), 404, "event_gone"],
    [google(500), 502, "calendar_save_failed"],
    [new Error("socket hang up"), 502, "calendar_save_failed"],
    [null, 502, "calendar_save_failed"],
  ])("gives a short code", (e, status, error) => expect(googleFailure(e)).toEqual({ status, error }));
});
