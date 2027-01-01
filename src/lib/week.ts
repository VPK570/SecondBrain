// The weekly review: what slipped, how the habits went and where a task can move to. Pure.

import { dayKey } from "@/lib/dates";
import { rangeDays } from "@/lib/done";
import { comingUp, GLANCE_DAYS, type SoonItem } from "@/lib/glance";
import { perDay, targetOf } from "@/lib/habitGrowth";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";
import { dayInText, dayName, quickDays } from "@/lib/taskWhen";
import { buildDay, daysBetween, lateSince, type TaskItem } from "@/lib/timeline";

export type Which = "this" | "last";

/** Monday to Sunday, as "YYYY-MM-DD". */
export function weekDays(which: Which, now: Date): string[] {
  return rangeDays("week", which === "this" ? now : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
}

/** On Monday this week is still empty, so the review starts with the one before. */
export const firstWeek = (now: Date): Which => (now.getDay() === 1 ? "last" : "this");

/** Open tasks meant for an earlier day, oldest first. What ran out of time today can still happen today. */
export function slipped(tasks: Task[], now: Date): TaskItem[] {
  const today = dayKey(now);
  return buildDay({ now, tasks }).overdue.filter(({ task }) => lateSince(task) < today);
}

/** Where a task that slipped can go: tomorrow, or the start of next week. */
export function laterDays(now: Date): { label: string; day: string }[] {
  const [, tomorrow, , monday] = quickDays(now);
  return tomorrow.day === monday.day ? [tomorrow] : [tomorrow, { label: dayName(monday.day, now), day: monday.day }];
}

export const movedMessage = (count: number, day: string, now: Date) =>
  `${count} ${count === 1 ? "task" : "tasks"} moved to ${dayInText(day, now)}`;

export interface HabitWeek {
  habit: Habit;
  /** Days kept, or check-ins for a weekly habit. */
  count: number;
  of: number;
}

/** How each daily and weekly habit went on `days`. Days still to come, and days before the habit was made, don't count. */
export function habitWeek(habits: Habit[], logs: HabitLog[], days: string[], now: Date): HabitWeek[] {
  const today = dayKey(now);
  const past = days.filter((day) => day <= today);
  const out: HabitWeek[] = [];
  habits.forEach((habit) => {
    if (habit.frequency === "monthly") return;
    const since = habit.created_at ? dayKey(new Date(habit.created_at)) : "";
    const own = logs.filter((log) => log.habit_id === habit.id && past.indexOf(log.logged_date) !== -1);
    if (habit.frequency === "weekly") {
      if (since > days[days.length - 1]) return;
      out.push({ habit, count: own.reduce((sum, log) => sum + log.count, 0), of: targetOf(habit) });
      return;
    }
    const kept = own.filter((log) => log.count >= perDay(habit));
    // Ticked for a day before it was made: that day counts too.
    const counted = past.filter((day) => day >= since || kept.some((log) => log.logged_date === day));
    if (counted.length) out.push({ habit, count: kept.length, of: counted.length });
  });
  return out;
}

/** The next 7 days with today, by day. */
export function nextDays(input: Parameters<typeof comingUp>[0]): { day: string; items: SoonItem[] }[] {
  const today = dayKey(input.now);
  const out: { day: string; items: SoonItem[] }[] = [];
  comingUp(input, Infinity).forEach((item) => {
    if (daysBetween(today, item.day) >= GLANCE_DAYS) return;
    const last = out[out.length - 1];
    if (last?.day === item.day) last.items.push(item);
    else out.push({ day: item.day, items: [item] });
  });
  return out;
}
