// Choosing when a task happens. `scheduled_for` is the day to work on it and
// `due_date` is the deadline, the only one of the two that can have a time.

import { dayKey, dueDayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import type { Task } from "@/lib/queries";
import { isAllDayValue, timedValue } from "@/lib/recurrence";

export interface WhenPatch {
  scheduled_for?: string | null;
  due_date?: string | null;
}

type Dated = Pick<Task, "due_date" | "scheduled_for">;

const pad = (n: number) => String(n).padStart(2, "0");

/** The day to work on it, as "YYYY-MM-DD". */
export const plannedFor = (task: Pick<Task, "scheduled_for">) => task.scheduled_for?.slice(0, 10) || null;

export const deadlineDay = (task: Pick<Task, "due_date">) => (task.due_date ? dueDayKey(task.due_date) : null);

/** The time in a `due_date` as "HH:mm", for a time input. Empty for an all-day date. */
export function timeOf(due: string | null): string {
  if (!due || isAllDayValue(due)) return "";
  const at = new Date(due);
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** A `due_date` from what is in the day and time inputs. Without a time it is all day. */
export function dueValue(day: string, time: string): string | null {
  if (!day) return null;
  if (!time) return day;
  const [hours, minutes] = time.split(":").map(Number);
  const at = parseLocalDate(day);
  at.setHours(hours, minutes, 0, 0);
  return timedValue(at);
}

// ── Days in words ────────────────────────────────────────────────────

/** "5:15 pm". */
export function clock(at: Date): string {
  const hours = at.getHours();
  return `${hours % 12 || 12}:${pad(at.getMinutes())} ${hours < 12 ? "am" : "pm"}`;
}

/** "Today", "Tomorrow", "Yesterday" or "Wed 30 Dec", with the year when it isn't this one. */
export function dayName(day: string, now = new Date()): string {
  const near = (offset: number) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
  if (day === near(0)) return "Today";
  if (day === near(1)) return "Tomorrow";
  if (day === near(-1)) return "Yesterday";
  const date = parseLocalDate(day);
  return date
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    })
    .replace(",", "");
}

/** `dayName` for the middle of a sentence. */
export function dayInText(day: string, now = new Date()): string {
  const name = dayName(day, now);
  return name.indexOf(" ") === -1 ? name.toLowerCase() : name;
}

export interface QuickDay {
  label: string;
  day: string;
}

/** The days offered as one tap. "Weekend" is the coming Saturday, "Next week" the coming Monday. */
export function quickDays(now = new Date()): QuickDay[] {
  const ahead = (days: number) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  const until = (weekday: number) => ((weekday - now.getDay() + 6) % 7) + 1;
  return [
    { label: "Today", day: ahead(0) },
    { label: "Tomorrow", day: ahead(1) },
    { label: "Weekend", day: ahead(until(6)) },
    { label: "Next week", day: ahead(until(1)) },
  ];
}

// ── Changing it ──────────────────────────────────────────────────────

/**
 * Plan a task for a day. A deadline before that day moves along and keeps its
 * time. One that is later stays, so a repeating task done early still counts
 * from its own date.
 */
export function planDay(task: Dated, day: string): WhenPatch {
  const due = deadlineDay(task);
  if (!due || due >= day) return { scheduled_for: day };
  return { scheduled_for: day, due_date: dueValue(day, timeOf(task.due_date)) };
}

/** What to say after `planDay`. */
export function plannedMessage(task: Dated, patch: WhenPatch, now = new Date()): string {
  const text = `Planned for ${dayInText(patch.scheduled_for!, now)}`;
  const late = deadlineDay(task);
  // Moving a deadline that has passed is the point, so it needs no mention.
  return patch.due_date && late && late >= dayKey(now) ? `${text}. The deadline moved too.` : text;
}

/** The deadline as its two inputs show it. */
export interface DeadlineInput {
  day: string;
  time: string;
}

export const deadlineInput = (task: Pick<Task, "due_date">): DeadlineInput => ({
  day: deadlineDay(task) ?? "",
  time: timeOf(task.due_date),
});

/** The day a time belongs to when none was picked: the planned day, else the next time the clock shows it. */
export function dayForTime(task: Pick<Task, "scheduled_for">, time: string, now = new Date()): string {
  const today = dayKey(now);
  const planned = plannedFor(task);
  if (planned && planned > today) return planned;
  const passed = time <= `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return passed ? dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) : today;
}

/** False while a date is still being typed: browsers report the year 0002 on the way to 2026. */
export const isFinishedDate = (day: string) => day === "" || /^20\d\d-/.test(day);

/** Set or clear the deadline. A planned day after it moves back to it. */
export function setDeadline(task: Dated, input: DeadlineInput): WhenPatch {
  const due_date = dueValue(input.day, input.time);
  const planned = plannedFor(task);
  return due_date && planned && planned > input.day ? { due_date, scheduled_for: input.day } : { due_date };
}
