import { describe, expect, it } from "vitest";
import { collectBrief, fallbackBrief, normalizeBrief, pickTop3, type CollectInput } from "./collect";

// India: UTC+5:30 → getTimezoneOffset() = -330.
const IST = -330;
const now = new Date("2026-03-10T04:00:00Z"); // 09:30 local

function input(partial: Partial<CollectInput> = {}): CollectInput {
  return { tasks: [], habits: [], logs: [], events: [], inboxCount: 0, ...partial };
}

describe("collectBrief", () => {
  it("splits overdue and due-today by the user's local day", () => {
    const facts = collectBrief(
      input({
        tasks: [
          { id: "1", title: "Old", status: "todo", priority: null, due_date: "2026-03-08" },
          { id: "2", title: "All-day today", status: "todo", priority: "low", due_date: "2026-03-10T00:00:00+00:00" },
          // 2026-03-09T20:00Z = 01:30 on the 10th in IST → today, not overdue
          { id: "3", title: "Late night", status: "todo", priority: null, due_date: "2026-03-09T20:00:00Z" },
          { id: "4", title: "Done", status: "done", priority: null, due_date: "2026-03-08" },
          { id: "5", title: "Future", status: "todo", priority: null, due_date: "2026-03-12" },
          { id: "6", title: "Snoozed", status: "todo", priority: null, due_date: "2026-03-01", snoozed_until: "2026-03-11T00:00:00Z" },
          { id: "7", title: "Scheduled", status: "todo", priority: "high", due_date: null, scheduled_for: "2026-03-10" },
        ],
      }),
      "2026-03-10",
      now,
      IST
    );
    expect(facts.overdue.map((t) => t.title)).toEqual(["Old"]);
    expect(facts.dueToday.map((t) => t.title)).toEqual(["Scheduled", "All-day today", "Late night"]);
    expect(facts.dueToday.find((t) => t.id === "3")?.time).toBe("01:30");
  });

  it("lists daily habits not yet at target", () => {
    const facts = collectBrief(
      input({
        habits: [
          { id: "h1", name: "Read", frequency: "daily", target_count: 1 },
          { id: "h2", name: "Water", frequency: "daily", target_count: 8 },
          { id: "h3", name: "Review week", frequency: "weekly", target_count: 1 },
        ],
        logs: [
          { habit_id: "h1", logged_date: "2026-03-10", count: 1 },
          { habit_id: "h2", logged_date: "2026-03-10", count: 3 },
          { habit_id: "h2", logged_date: "2026-03-09", count: 8 },
        ],
      }),
      "2026-03-10",
      now,
      IST
    );
    expect(facts.habitsLeft).toEqual(["Water"]);
  });

  it("keeps today's events in local time order", () => {
    const facts = collectBrief(
      input({
        events: [
          { id: "a", calendarId: "p", title: "Lunch", start: "2026-03-10T07:00:00Z", end: "2026-03-10T08:00:00Z", allDay: false, htmlLink: null, location: null },
          { id: "b", calendarId: "p", title: "Standup", start: "2026-03-10T03:30:00Z", end: "2026-03-10T04:00:00Z", allDay: false, htmlLink: null, location: null },
          { id: "c", calendarId: "p", title: "Holiday", start: "2026-03-10", end: "2026-03-11", allDay: true, htmlLink: null, location: null },
          // 19:00Z on the 10th is 00:30 on the 11th in IST → not today
          { id: "d", calendarId: "p", title: "Tomorrow", start: "2026-03-10T19:00:00Z", end: "2026-03-10T20:00:00Z", allDay: false, htmlLink: null, location: null },
        ],
      }),
      "2026-03-10",
      now,
      IST
    );
    expect(facts.events).toEqual([
      { title: "Holiday", time: null },
      { title: "Standup", time: "09:00" },
      { title: "Lunch", time: "12:30" },
    ]);
  });
});

const facts = {
  day: "2026-03-10",
  overdue: [{ id: "1", title: "Pay rent", priority: "high", time: null, day: "2026-03-08" }],
  dueToday: [
    { id: "2", title: "Gym", priority: null, time: "18:00", day: "2026-03-10" },
    { id: "3", title: "Call mom", priority: null, time: null, day: "2026-03-10" },
    { id: "4", title: "Essay", priority: null, time: null, day: "2026-03-10" },
  ],
  habitsLeft: ["Read"],
  events: [{ title: "Standup", time: "09:00" }],
  inboxCount: 2,
};

describe("fallbackBrief", () => {
  it("summarizes without AI", () => {
    const b = fallbackBrief(facts);
    expect(b.lines).toHaveLength(5);
    expect(b.lines[0]).toContain("Pay rent");
    expect(b.top3).toEqual(["Pay rent", "Gym", "Call mom"]);
  });
  it("says the day is clear when it is", () => {
    expect(fallbackBrief({ ...facts, overdue: [], dueToday: [], habitsLeft: [], events: [], inboxCount: 0 }).lines).toEqual([
      "Nothing due and nothing scheduled. A clear day.",
    ]);
  });
});

describe("normalizeBrief", () => {
  it("keeps only real task titles in top3 and caps lines", () => {
    const b = normalizeBrief({ lines: ["a", "", "b", "c", "d", "e", "f"], top3: ["Essay", "Hack the planet", "Essay"] }, facts);
    expect(b?.lines).toEqual(["a", "b", "c", "d", "e"]);
    expect(b?.top3).toEqual(["Essay"]);
  });
  it("falls back to computed top3 and rejects empty output", () => {
    expect(normalizeBrief({ lines: ["ok"], top3: [] }, facts)?.top3).toEqual(pickTop3(facts));
    expect(normalizeBrief({ lines: [] }, facts)).toBeNull();
    expect(normalizeBrief("nonsense", facts)).toBeNull();
  });
});
