import { parseLocalDate } from "@/lib/parseLocalDate";
import { isAllDayValue } from "@/lib/recurrence";

/** A date's local calendar day as "YYYY-MM-DD". */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The local day `days` days before today, as "YYYY-MM-DD". */
export function daysAgo(days: number, now = new Date()): string {
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
}

/**
 * The calendar day of a task's `due_date`, as local midnight. All-day dates are
 * stored as midnight UTC, so their day is the one written in the value. Timed
 * dates fall on whatever day it is here at that moment.
 */
export function dueDay(value: string): Date {
  if (isAllDayValue(value)) return parseLocalDate(value.slice(0, 10));
  const at = new Date(value);
  return new Date(at.getFullYear(), at.getMonth(), at.getDate());
}

/** `dueDay` as "YYYY-MM-DD", for comparing days and filling date inputs. */
export function dueDayKey(value: string): string {
  return dayKey(dueDay(value));
}
