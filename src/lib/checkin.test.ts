import { Storage } from "happy-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkinDue, readCheckins, saveCheckin } from "./checkin";
import { clearSavedRows } from "./savedRows";

// Newer Node versions have an empty localStorage of their own that hides happy-dom's.
vi.stubGlobal("localStorage", new Storage());

const at = (hour: number, minute = 0) => new Date(2026, 5, 10, hour, minute);
const TODAY = "2026-06-10";

beforeEach(() => localStorage.clear());

describe("checkinDue", () => {
  it("offers the plan in the morning and the wrap-up in the evening", () => {
    expect([4, 5, 11, 12, 18, 19, 23].map((hour) => checkinDue(at(hour), []))).toEqual([
      null,
      "morning",
      "morning",
      null,
      null,
      "evening",
      "evening",
    ]);
  });

  it("offers each once a day", () => {
    expect(checkinDue(at(8), [{ kind: "morning", day: TODAY }])).toBeNull();
    expect(checkinDue(at(20), [{ kind: "morning", day: TODAY }])).toBe("evening");
    expect(checkinDue(at(8), [{ kind: "morning", day: "2026-06-09" }])).toBe("morning");
  });
});

describe("remembering check-ins", () => {
  it("keeps the last day of each kind per user, and signing out clears it", () => {
    saveCheckin("a", "morning", "2026-06-09");
    saveCheckin("a", "evening", "2026-06-09");
    saveCheckin("a", "morning", TODAY);
    expect(readCheckins("a")).toEqual([
      { kind: "evening", day: "2026-06-09" },
      { kind: "morning", day: TODAY },
    ]);
    expect(readCheckins("b")).toEqual([]);
    clearSavedRows();
    expect(localStorage.length).toBe(0);
  });

  it("still remembers while storage is blocked", () => {
    const blocked = new Storage();
    blocked.setItem = blocked.getItem = () => {
      throw new DOMException("no", "SecurityError");
    };
    vi.stubGlobal("localStorage", blocked);
    saveCheckin("c", "evening", TODAY);
    expect(readCheckins("c")).toEqual([{ kind: "evening", day: TODAY }]);
    vi.stubGlobal("localStorage", new Storage());
  });
});
