import { describe, expect, it } from "vitest";
import { describeRule, isAllDayValue, nextDueDate, nextOccurrence, parseRule, serializeRule, timedValue } from "./recurrence";

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const iso = (dt: Date) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

describe("parseRule / serializeRule", () => {
  it("round-trips valid rules", () => {
    for (const r of ["daily", "weekdays", "weekly:1,3,5", "monthly:31"]) {
      expect(serializeRule(parseRule(r)!)).toBe(r);
    }
  });
  it("rejects invalid rules", () => {
    for (const r of [null, "", "yearly", "weekly:", "weekly:9", "monthly:0", "monthly:32", "monthly:x"]) {
      expect(parseRule(r)).toBeNull();
    }
  });
  it("sorts and de-duplicates weekly days", () => {
    expect(serializeRule(parseRule("weekly:5,1,5")!)).toBe("weekly:1,5");
  });
  it("describes rules", () => {
    expect(describeRule("weekly:1,3")).toBe("Weekly on Mon, Wed");
    expect(describeRule(null)).toBe("Never");
  });
});

describe("nextOccurrence", () => {
  it("daily is the next day, across month and year ends", () => {
    expect(iso(nextOccurrence({ kind: "daily" }, d(2025, 12, 31)))).toBe("2026-01-01");
  });
  it("weekdays skips the weekend", () => {
    expect(iso(nextOccurrence({ kind: "weekdays" }, d(2025, 12, 19)))).toBe("2025-12-22"); // Fri → Mon
    expect(iso(nextOccurrence({ kind: "weekdays" }, d(2025, 12, 20)))).toBe("2025-12-22"); // Sat → Mon
  });
  it("weekly picks the next listed weekday", () => {
    const r = parseRule("weekly:1,4")!; // Mon, Thu
    expect(iso(nextOccurrence(r, d(2025, 12, 15)))).toBe("2025-12-18"); // Mon → Thu
    expect(iso(nextOccurrence(r, d(2025, 12, 18)))).toBe("2025-12-22"); // Thu → Mon
  });
  it("monthly clamps to short months", () => {
    const r = parseRule("monthly:31")!;
    expect(iso(nextOccurrence(r, d(2026, 1, 31)))).toBe("2026-02-28");
    expect(iso(nextOccurrence(r, d(2026, 2, 28)))).toBe("2026-03-31");
    expect(iso(nextOccurrence(r, d(2028, 1, 31)))).toBe("2028-02-29"); // leap year
  });
  it("monthly later in the same month", () => {
    expect(iso(nextOccurrence(parseRule("monthly:20")!, d(2025, 12, 5)))).toBe("2025-12-20");
    expect(iso(nextOccurrence(parseRule("monthly:5")!, d(2025, 12, 31)))).toBe("2026-01-05");
  });
  it("is DST-safe (local days, not 24h steps)", () => {
    // US DST starts 8 Mar 2026, EU 29 Mar 2026; dates must still step by one day.
    expect(iso(nextOccurrence({ kind: "daily" }, d(2026, 3, 8)))).toBe("2026-03-09");
    expect(iso(nextOccurrence({ kind: "daily" }, d(2026, 3, 29)))).toBe("2026-03-30");
    expect(iso(nextOccurrence({ kind: "daily" }, d(2026, 10, 25)))).toBe("2026-10-26");
  });
});

describe("nextDueDate", () => {
  const NOW = new Date(2025, 11, 17, 9, 0); // Wed 17 Dec 2025

  it("advances an all-day task due today", () => {
    expect(nextDueDate("daily", "2025-12-17", NOW)).toBe("2025-12-18");
  });
  it("accepts DB timestamp form for all-day dates at midnight UTC", () => {
    expect(nextDueDate("daily", "2025-12-17T00:00:00+00:00", NOW)).toBe("2025-12-18");
    expect(nextDueDate("daily", "2025-12-17T00:00:00Z", NOW)).toBe("2025-12-18");
  });
  it("skips past today for overdue tasks", () => {
    expect(nextDueDate("daily", "2025-12-10", NOW)).toBe("2025-12-18");
    expect(nextDueDate("weekly:1", "2025-12-01", NOW)).toBe("2025-12-22");
  });
  it("uses today when there is no due date", () => {
    expect(nextDueDate("weekdays", null, NOW)).toBe("2025-12-18");
  });
  it("keeps the time of day for timed tasks", () => {
    const due = new Date(2025, 11, 17, 18, 30).toISOString();
    const next = new Date(nextDueDate("daily", due, NOW)!);
    expect(iso(next)).toBe("2025-12-18");
    expect(next.getHours()).toBe(18);
    expect(next.getMinutes()).toBe(30);
  });
  it("returns null for an invalid rule", () => {
    expect(nextDueDate("nope", "2025-12-17", NOW)).toBeNull();
  });
});

describe("timedValue", () => {
  it("never looks like a whole day", () => {
    expect(timedValue(new Date("2026-12-30T00:00:00Z"))).toBe("2026-12-30T00:00:01.000Z");
    expect(timedValue(new Date("2026-12-30T11:30:00Z"))).toBe("2026-12-30T11:30:00.000Z");
  });

  it("keeps the time of a repeating task at 5:30 am in India", () => {
    const zone = process.env.TZ;
    process.env.TZ = "Asia/Kolkata";
    try {
      const next = nextDueDate("daily", "2026-12-30T00:00:01+00:00", new Date("2026-12-30T06:00:00Z"))!;
      expect(isAllDayValue(next)).toBe(false);
      expect(new Date(next).getHours() * 60 + new Date(next).getMinutes()).toBe(5 * 60 + 30);
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
});
