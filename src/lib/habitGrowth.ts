// How a habit is doing: today's count, its streak, and how big its Potto is.

import { dayKey } from "@/lib/dates";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import { parseLocalDate } from "@/lib/parseLocalDate";

/** Check-ins by habit, then by day. */
export type LogIndex = Record<string, Record<string, HabitLog>>;

export function indexLogs(logs: HabitLog[]): LogIndex {
  const index: LogIndex = {};
  logs.forEach((log) => {
    if (log.count > 0) (index[log.habit_id] = index[log.habit_id] ?? {})[log.logged_date] = log;
  });
  return index;
}

type Rhythm = Pick<Habit, "frequency" | "target_count">;

export const targetOf = (habit: Pick<Habit, "target_count">) => Math.max(1, habit.target_count || 1);

/** How often one day can count. Eight glasses of water are one day, three gym visits a week are three. */
export const perDay = (habit: Rhythm) => (habit.frequency === "daily" ? targetOf(habit) : 1);

/** The first day of the habit's day, week (from Monday) or month. */
function periodStart(habit: Rhythm, day: Date): Date {
  const [y, m, d] = [day.getFullYear(), day.getMonth(), day.getDate()];
  if (habit.frequency === "weekly") return new Date(y, m, d - ((day.getDay() + 6) % 7));
  return habit.frequency === "monthly" ? new Date(y, m, 1) : new Date(y, m, d);
}

function periodBefore(habit: Rhythm, start: Date): Date {
  const [y, m, d] = [start.getFullYear(), start.getMonth(), start.getDate()];
  if (habit.frequency === "monthly") return new Date(y, m - 1, 1);
  return new Date(y, m, d - (habit.frequency === "weekly" ? 7 : 1));
}

export interface HabitState {
  habit: Habit;
  /** Today's check-in. */
  log?: HabitLog;
  /** Check-ins today, this week or this month. */
  count: number;
  target: number;
  /** Nothing is left to do today, this week or this month. */
  done: boolean;
  /** Days with at least one check-in. Missing a day never takes any away. */
  days: number;
  /** Days, weeks or months in a row. One that isn't over yet doesn't break it. */
  streak: number;
  best: number;
}

export function habitState(habit: Habit, index: LogIndex, now = new Date()): HabitState {
  const own = index[habit.id] ?? {};
  const target = targetOf(habit);
  const sums: Record<string, number> = {};
  const days = Object.keys(own).sort();
  days.forEach((day) => {
    const start = dayKey(periodStart(habit, parseLocalDate(day)));
    sums[start] = (sums[start] ?? 0) + own[day].count;
  });
  const kept = (start: Date) => (sums[dayKey(start)] ?? 0) >= target;

  const current = periodStart(habit, now);
  const runUpTo = (start: Date) => {
    let run = 0;
    for (let at = start; kept(at); at = periodBefore(habit, at)) run++;
    return run;
  };

  let best = 0;
  let run = 0;
  let last = "";
  Object.keys(sums)
    .filter((start) => sums[start] >= target)
    .sort()
    .forEach((start) => {
      run = dayKey(periodBefore(habit, parseLocalDate(start))) === last ? run + 1 : 1;
      last = start;
      best = Math.max(best, run);
    });

  const count = sums[dayKey(current)] ?? 0;
  return {
    habit,
    log: own[dayKey(now)],
    count,
    target,
    done: count >= target,
    days: days.length,
    streak: kept(current) ? runUpTo(current) : runUpTo(periodBefore(habit, current)),
    best,
  };
}

/** The number of days at which a Potto grows next, or null when it is in full flower. */
export const nextGrowth = (days: number) => (days < 4 ? 4 : days < 21 ? 21 : null);

const UNIT = { daily: "day", weekly: "week", monthly: "month" };

/** "4 days in a row", or null below two. */
export function streakText({ habit, streak }: Pick<HabitState, "habit" | "streak">): string | null {
  return streak > 1 ? `${streak} ${UNIT[habit.frequency]}s in a row` : null;
}

/** "3 of 8 today", "1 of 3 this week", or null for a plain daily habit. */
export function countText(habit: Rhythm, count: number): string | null {
  const target = targetOf(habit);
  if (habit.frequency === "daily") return target > 1 ? `${count} of ${target} today` : null;
  const period = `this ${UNIT[habit.frequency]}`;
  return count >= target ? `Done ${period}` : target > 1 ? `${count} of ${target} ${period}` : `Once ${period}`;
}

// ── All habits together ──────────────────────────────────────────────

/** How much of a day's habits was done, from 0 to 1. A habit counts from the day it was made. */
export function dayShare(habits: Habit[], index: LogIndex, day: string): number {
  let asked = 0;
  let done = 0;
  habits.forEach((habit) => {
    const count = index[habit.id]?.[day]?.count ?? 0;
    // A weekly or monthly habit isn't missing on the days without it.
    if (count > 0 || (habit.frequency === "daily" && dayKey(new Date(habit.created_at)) <= day)) asked++;
    if (count >= perDay(habit)) done++;
  });
  return asked ? done / asked : 0;
}

export interface MonthDay {
  day: string;
  /** false for the days of the months around it that fill up the weeks. */
  inMonth: boolean;
}

/** Whole weeks from Monday that cover a month. */
export function monthDays(month: Date): MonthDay[] {
  const [y, m] = [month.getFullYear(), month.getMonth()];
  const before = (new Date(y, m, 1).getDay() + 6) % 7;
  const length = Math.ceil((before + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length }, (_, i) => {
    const date = new Date(y, m, 1 - before + i);
    return { day: dayKey(date), inMonth: date.getMonth() === m };
  });
}

export interface FullDays {
  /** Days in a row, up to today, on which every habit was done. */
  now: number;
  best: number;
}

/** Streaks of days with everything done. Today only counts once it is full. */
export function fullDays(habits: Habit[], index: LogIndex, now = new Date()): FullDays {
  const all: Record<string, true> = {};
  habits.forEach((habit) => Object.keys(index[habit.id] ?? {}).forEach((day) => (all[day] = true)));
  const today = dayKey(now);
  let best = 0;
  let run = 0;
  let last = "";
  Object.keys(all)
    .sort()
    .filter((day) => day <= today && dayShare(habits, index, day) === 1)
    .forEach((day) => {
      const date = parseLocalDate(day);
      const yesterday = dayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1));
      run = yesterday === last ? run + 1 : 1;
      last = day;
      best = Math.max(best, run);
    });
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  return { now: last === today || last === yesterday ? run : 0, best };
}
