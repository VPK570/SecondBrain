// Finding room for tasks that have no time yet. Pure.
import { shiftDay } from "@/lib/calendarEvent";
import { snapUp, type Span } from "@/lib/calendarLayout";
import { dayKey, dueDayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import type { Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";

const MINUTE = 60_000;

/** Times offered are between these hours. Any other time can still be typed in. */
const DAY_STARTS = 7;
const DAY_ENDS = 22;
/** Offers on one day are at least this far apart, or a free day would only offer its morning. */
const APART = 60 * MINUTE;
const HALF_HOUR = 30 * MINUTE;

export interface SlotSearch {
  busy: Span[];
  /** The earliest moment to offer. */
  from: number;
  minutes: number;
  perDay?: number;
  days?: number;
}

/** The next moments with `minutes` free, a few for each day. */
export function freeSlots({ busy, from, minutes, perDay = 3, days = 3 }: SlotSearch): number[] {
  const length = minutes * MINUTE;
  const first = dayKey(new Date(from));
  const slots: number[] = [];

  for (let i = 0; i < days; i++) {
    const date = parseLocalDate(shiftDay(first, i));
    const hour = (h: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), h).getTime();
    const close = hour(DAY_ENDS);
    let at = Math.max(snapUp(from), hour(DAY_STARTS));
    let found = 0;
    while (found < perDay && at + length <= close) {
      const inTheWay = blocker(busy, at, at + length);
      if (inTheWay) {
        at = snapUp(inTheWay.end);
        continue;
      }
      slots.push(at);
      found += 1;
      at = Math.ceil((at + Math.max(length, APART)) / HALF_HOUR) * HALF_HOUR;
    }
  }
  return slots;
}

function blocker(busy: Span[], start: number, end: number): Span | undefined {
  // Something without a length takes no room, and could never be passed.
  return busy.find((b) => b.end > b.start && b.start < end && b.end > start);
}

/**
 * A moment as a task's due_date. Midnight in London is how the database writes
 * "any time that day", and in India that is 5:30 am. One second later still
 * reads as 5:30, and stays a time.
 */
export function timedDueDate(moment: number): string {
  const value = new Date(moment).toISOString();
  return isAllDayValue(value) ? new Date(moment + 1000).toISOString() : value;
}

const PRIORITY: Record<string, number> = { high: 0, medium: 1, low: 2 };

/**
 * Open tasks that have no time, the ones that matter for `day` first: due or
 * planned by then, then without any date, then later ones.
 */
export function tasksWithoutTime(tasks: Task[], day: string, now: number): Task[] {
  const dated = (task: Task) => {
    const due = task.due_date ? dueDayKey(task.due_date) : null;
    const planned = task.scheduled_for ?? null;
    return due && planned ? (due < planned ? due : planned) : (due ?? planned);
  };
  const rank = (date: string | null) => (date === null ? 1 : date <= day ? 0 : 2);
  return tasks
    .filter(
      (task) =>
        task.status !== "done" &&
        (!task.due_date || isAllDayValue(task.due_date)) &&
        (!task.snoozed_until || new Date(task.snoozed_until).getTime() <= now)
    )
    .map((task) => ({ task, date: dated(task), priority: PRIORITY[task.priority ?? ""] ?? 3 }))
    .sort(
      (a, b) =>
        rank(a.date) - rank(b.date) || (a.date ?? "").localeCompare(b.date ?? "") || a.priority - b.priority
    )
    .map(({ task }) => task);
}
