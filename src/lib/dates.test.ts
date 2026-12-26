import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayKey, daysAgo, dueDay, dueDayKey } from "./dates";
import { formatDue } from "./formatDue";
import { groupByDay } from "./groupByDay";
import { isOverdue } from "./isOverdue";

const realZone = process.env.TZ;

/** getTimezoneOffset() on Jan 15, to prove the zone really changed. */
const zones: [string, number][] = [
  ["America/New_York", 300],
  ["Asia/Kolkata", -330],
  ["UTC", 0],
];

describe.each(zones)("due dates in %s", (zone, offset) => {
  beforeEach(() => {
    process.env.TZ = zone;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    if (realZone === undefined) delete process.env.TZ;
    else process.env.TZ = realZone;
  });

  // How the database hands back an all-day date.
  const allDay = (day: string) => `${day}T00:00:00+00:00`;
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 0, day, hour, minute).toISOString();

  it("runs in the zone it says", () => {
    expect(new Date().getTimezoneOffset()).toBe(offset);
  });

  it("reads an all-day date as the day written in it", () => {
    expect(dueDayKey("2026-01-15")).toBe("2026-01-15");
    expect(dueDayKey(allDay("2026-01-15"))).toBe("2026-01-15");
    expect(dueDay(allDay("2026-01-15")).getTime()).toBe(new Date(2026, 0, 15).getTime());
  });

  it("reads a timed date as the local day it falls on", () => {
    expect(dueDayKey(at(16, 0, 30))).toBe("2026-01-16");
    expect(dueDayKey(at(15, 23, 45))).toBe("2026-01-15");
  });

  it("calls an all-day task overdue only from the next local day", () => {
    expect(isOverdue(allDay("2026-01-15"), "todo")).toBe(false);
    expect(isOverdue(allDay("2026-01-16"), "todo")).toBe(false);
    expect(isOverdue(allDay("2026-01-14"), "todo")).toBe(true);
    vi.setSystemTime(new Date(2026, 0, 15, 23, 59));
    expect(isOverdue(allDay("2026-01-15"), "todo")).toBe(false);
    vi.setSystemTime(new Date(2026, 0, 16, 0, 1));
    expect(isOverdue(allDay("2026-01-15"), "todo")).toBe(true);
  });

  it("calls a timed task overdue once its time has passed", () => {
    expect(isOverdue(at(15, 11, 59), "todo")).toBe(true);
    expect(isOverdue(at(15, 12, 1), "todo")).toBe(false);
  });

  it("never calls a finished or undated task overdue", () => {
    expect(isOverdue(at(10, 9), "done")).toBe(false);
    expect(isOverdue(null, "todo")).toBe(false);
  });

  it("names the local day", () => {
    expect(formatDue(allDay("2026-01-15"))).toEqual({ text: "Today", overdue: false });
    expect(formatDue(allDay("2026-01-14"))).toEqual({ text: "Yesterday", overdue: true });
    expect(formatDue(at(16, 0, 30))).toEqual({ text: "Tomorrow", overdue: false });
    expect(formatDue(at(15, 23, 30))).toEqual({ text: "Today", overdue: false });
    expect(formatDue(at(15, 8, 30))).toEqual({ text: "Today", overdue: true });
  });

  it("groups by the local day", () => {
    const groups = groupByDay([{ due_date: allDay("2026-01-16") }, { due_date: at(16, 0, 30) }, { due_date: at(16, 23, 30) }]);
    expect(groups.map((g) => [g.label, g.tasks.length])).toEqual([["Tomorrow", 3]]);
  });

  it("counts days back across a month", () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(daysAgo(20)).toBe("2025-12-26");
  });
});
