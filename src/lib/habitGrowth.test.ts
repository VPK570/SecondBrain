import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ columns: [] as string[], missing: true }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => {
      let columns = "";
      const chain = {
        select: (list: string) => (db.columns.push(list), (columns = list), chain),
        eq: () => chain,
        order: () => chain,
        range: async () =>
          db.missing && columns.indexOf("archived_at") !== -1
            ? { data: null, error: { code: "42703", message: "column habits.archived_at does not exist" } }
            : { data: [{ id: "h1" }], error: null },
      };
      return chain;
    },
  }),
}));

import { countText, dayShare, fullDays, habitState, indexLogs, monthDays, nextGrowth, streakText } from "./habitGrowth";
import { loadHabits, type Habit, type HabitLog } from "./habitQueries";

// Wednesday 30 December 2026.
const now = new Date(2026, 11, 30, 16, 22);
const habit = (fields: Partial<Habit> = {}) =>
  ({ id: "h", name: "Gym", icon: "", frequency: "daily", target_count: 1, created_at: "2026-01-01T12:00:00Z", ...fields }) as Habit;
const log = (day: string, count = 1, habit_id = "h") => ({ id: `${habit_id}${day}`, habit_id, user_id: "u", logged_date: day, count, notes: null }) as HabitLog;
const state = (h: Habit, ...logs: HabitLog[]) => habitState(h, indexLogs(logs), now);

describe("habitState", () => {
  it("keeps a daily streak going until today is over", () => {
    expect(state(habit(), log("2026-12-28"), log("2026-12-29"))).toMatchObject({ streak: 2, best: 2, days: 2, done: false });
    expect(state(habit(), log("2026-12-29"), log("2026-12-30"))).toMatchObject({ streak: 2, done: true });
  });

  it("never takes days away from a Potto for a missed one", () => {
    const missed = state(habit(), log("2026-12-01"), log("2026-12-02"), log("2026-12-03"), log("2026-12-10"), log("2026-12-20"));
    expect(missed).toMatchObject({ streak: 0, best: 3, days: 5 });
  });

  it("doesn't shrink a Potto when the target goes up", () => {
    expect(state(habit({ target_count: 8 }), log("2026-12-28", 1), log("2026-12-29", 8))).toMatchObject({ days: 2, streak: 1, count: 0, target: 8 });
  });

  it("adds up a week from Monday, and counts weeks in a row", () => {
    const weekly = habit({ frequency: "weekly", target_count: 2 });
    const s = state(weekly, log("2026-12-15"), log("2026-12-18"), log("2026-12-21"), log("2026-12-27"), log("2026-12-28"));
    expect(s).toMatchObject({ count: 1, done: false, streak: 2, best: 2 });
    expect([streakText(s), countText(weekly, s.count), countText(weekly, 2)]).toEqual(["2 weeks in a row", "1 of 2 this week", "Done this week"]);
  });

  it("counts months across a new year", () => {
    const monthly = habit({ frequency: "monthly" });
    const s = habitState(monthly, indexLogs([log("2026-11-30"), log("2026-12-01"), log("2027-01-31")]), new Date(2027, 0, 31));
    expect(s).toMatchObject({ streak: 3, best: 3, done: true });
  });

  it("knows when a Potto grows next", () => {
    expect([0, 3, 4, 20, 21, 90].map(nextGrowth)).toEqual([4, 4, 21, 21, null, null]);
  });
});

describe("all habits together", () => {
  const habits = [habit(), habit({ id: "w", frequency: "weekly" }), habit({ id: "new", created_at: new Date(2026, 11, 30, 9).toISOString() })];
  const index = indexLogs([log("2026-12-28"), log("2026-12-29"), log("2026-12-29", 1, "w"), log("2026-12-30")]);

  it("doesn't hold a day against a habit that wasn't there yet, or a weekly one", () => {
    expect(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"].map((day) => dayShare(habits, index, day))).toEqual([0, 1, 1, 0.5]);
  });

  it("counts full days in a row, with today still open", () => {
    expect(fullDays(habits, index, now)).toEqual({ now: 2, best: 2 });
    expect(fullDays([], {}, now)).toEqual({ now: 0, best: 0 });
  });

  it("covers a month in whole weeks", () => {
    const days = monthDays(new Date(2026, 11, 1));
    expect([days.length, days[0], days[1], days[34]]).toEqual([
      35,
      { day: "2026-11-30", inMonth: false },
      { day: "2026-12-01", inMonth: true },
      { day: "2027-01-03", inMonth: false },
    ]);
  });
});

it("still loads habits before 020_habit_archive.sql has been run", async () => {
  expect(await loadHabits("u")).toEqual({ data: [{ id: "h1" }], error: null });
  expect(db.columns).toHaveLength(2);
  db.missing = false;
  await loadHabits("u");
  expect(db.columns).toHaveLength(3);
  expect(db.columns[2]).toContain("archived_at");
});
