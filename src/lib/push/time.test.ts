import { describe, expect, it } from "vitest";
import { dailySlotDue, inQuietHours, localClock, timeToMinutes, tzOffsetMinutes } from "./time";

describe("tzOffsetMinutes", () => {
  it("matches getTimezoneOffset sign convention", () => {
    const at = new Date("2026-01-15T12:00:00Z");
    expect(tzOffsetMinutes("UTC", at)).toBe(0);
    expect(tzOffsetMinutes("Asia/Kolkata", at)).toBe(-330);
    expect(tzOffsetMinutes("America/New_York", at)).toBe(300);
  });
  it("follows daylight saving", () => {
    expect(tzOffsetMinutes("America/New_York", new Date("2026-07-15T12:00:00Z"))).toBe(240);
  });
  it("falls back to UTC for unknown zones", () => {
    expect(tzOffsetMinutes("Not/AZone", new Date())).toBe(0);
  });
});

describe("localClock", () => {
  it("gives the local day and minutes", () => {
    // 20:00Z = 01:30 next day in India
    expect(localClock("Asia/Kolkata", new Date("2026-03-09T20:00:00Z"))).toEqual({ day: "2026-03-10", minutes: 90, offset: -330 });
  });
});

describe("timeToMinutes", () => {
  it("parses HH:mm and HH:mm:ss and rejects junk", () => {
    expect(timeToMinutes("08:00")).toBe(480);
    expect(timeToMinutes("23:59:00")).toBe(1439);
    expect(timeToMinutes("25:00")).toBeNull();
    expect(timeToMinutes(null)).toBeNull();
  });
});

describe("inQuietHours", () => {
  it("handles same-day and overnight ranges", () => {
    expect(inQuietHours(13 * 60, "12:00", "14:00")).toBe(true);
    expect(inQuietHours(14 * 60, "12:00", "14:00")).toBe(false);
    expect(inQuietHours(23 * 60, "22:00", "07:00")).toBe(true);
    expect(inQuietHours(6 * 60, "22:00", "07:00")).toBe(true);
    expect(inQuietHours(8 * 60, "22:00", "07:00")).toBe(false);
  });
  it("is off when unset or empty", () => {
    expect(inQuietHours(0, null, "07:00")).toBe(false);
    expect(inQuietHours(0, "07:00", "07:00")).toBe(false);
  });
});

describe("dailySlotDue", () => {
  it("fires once inside the window", () => {
    expect(dailySlotDue(479, "08:00", "2026-03-10", null)).toBe(false);
    expect(dailySlotDue(480, "08:00", "2026-03-10", null)).toBe(true);
    expect(dailySlotDue(600, "08:00", "2026-03-10", "2026-03-09")).toBe(true);
    expect(dailySlotDue(600, "08:00", "2026-03-10", "2026-03-10")).toBe(false);
    expect(dailySlotDue(480 + 180, "08:00", "2026-03-10", null)).toBe(false);
    expect(dailySlotDue(600, null, "2026-03-10", null)).toBe(false);
  });
});
