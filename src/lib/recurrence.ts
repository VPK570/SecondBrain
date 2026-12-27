/**
 * Recurrence rules stored in tasks.recurrence_rule:
 *   "daily"          every day
 *   "weekdays"       Mon–Fri
 *   "weekly:1,3"     on the listed weekdays (0 = Sun … 6 = Sat)
 *   "monthly:15"     on that day of the month (clamped to month length)
 * All arithmetic is on local calendar days, so DST changes don't shift dates.
 */

export type RecurrenceRule =
  | { kind: "daily" }
  | { kind: "weekdays" }
  | { kind: "weekly"; days: number[] }
  | { kind: "monthly"; day: number };

export function parseRule(rule: string | null | undefined): RecurrenceRule | null {
  if (!rule) return null;
  const [kind, arg] = rule.split(":");
  if (kind === "daily") return { kind };
  if (kind === "weekdays") return { kind };
  if (kind === "weekly") {
    const days = Array.from(
      new Set((arg ?? "").split(",").filter((s) => s.trim() !== "").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
    ).sort();
    return days.length ? { kind, days } : null;
  }
  if (kind === "monthly") {
    const day = Number(arg);
    return Number.isInteger(day) && day >= 1 && day <= 31 ? { kind, day } : null;
  }
  return null;
}

export function serializeRule(rule: RecurrenceRule): string {
  switch (rule.kind) {
    case "weekly":
      return `weekly:${rule.days.join(",")}`;
    case "monthly":
      return `monthly:${rule.day}`;
    default:
      return rule.kind;
  }
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeRule(rule: string | null | undefined): string {
  const r = parseRule(rule);
  if (!r) return "Never";
  if (r.kind === "daily") return "Every day";
  if (r.kind === "weekdays") return "Weekdays";
  if (r.kind === "weekly") return `Weekly on ${r.days.map((d) => DAY_NAMES[d]).join(", ")}`;
  return `Monthly on day ${r.day}`;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

/** Next occurrence strictly after `from` (local day; time component ignored). */
export function nextOccurrence(rule: RecurrenceRule, from: Date): Date {
  const y = from.getFullYear();
  const m = from.getMonth();
  const d = from.getDate();

  if (rule.kind === "monthly") {
    const thisMonth = Math.min(rule.day, daysInMonth(y, m));
    if (thisMonth > d) return new Date(y, m, thisMonth);
    const ny = m === 11 ? y + 1 : y;
    const nm = (m + 1) % 12;
    return new Date(ny, nm, Math.min(rule.day, daysInMonth(ny, nm)));
  }

  for (let i = 1; i <= 7; i++) {
    const c = new Date(y, m, d + i);
    const wd = c.getDay();
    if (rule.kind === "daily") return c;
    if (rule.kind === "weekdays" && wd >= 1 && wd <= 5) return c;
    if (rule.kind === "weekly" && rule.days.includes(wd)) return c;
  }
  throw new Error("unreachable: weekly rule without days");
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function localDay(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * tasks.due_date is timestamptz: an all-day "YYYY-MM-DD" comes back from the
 * DB as midnight UTC ("2025-12-17T00:00:00+00:00"). Treat that as all-day.
 */
export function isAllDayValue(value: string) {
  return !value.includes("T") || /T00:00:00(\.0+)?(Z|\+00:00|\+00)?$/.test(value);
}

/**
 * A moment with a time, for due_date. Midnight UTC means "all day", but it is
 * 5:30 am in India. One second more keeps the time.
 */
export function timedValue(at: Date): string {
  const value = at.toISOString();
  return isAllDayValue(value) ? new Date(at.getTime() + 1000).toISOString() : value;
}

/**
 * Due date for the next instance after completing a task.
 * Starts from the task's due date (or today if none), then skips forward past
 * today so an overdue recurring task never spawns another overdue copy.
 * Keeps the time of day for timed due dates; returns "YYYY-MM-DD" otherwise.
 */
export function nextDueDate(ruleStr: string, dueDate: string | null, now: Date = new Date()): string | null {
  const rule = parseRule(ruleStr);
  if (!rule) return null;

  const hasTime = Boolean(dueDate && !isAllDayValue(dueDate));
  let base: Date;
  if (!dueDate) base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  else if (hasTime) base = new Date(dueDate);
  else {
    const [yy, mm, dd] = dueDate.slice(0, 10).split("-").map(Number);
    base = new Date(yy, mm - 1, dd);
  }

  const today = localDay(now);
  let next = nextOccurrence(rule, base);
  for (let guard = 0; localDay(next) <= today && guard < 1000; guard++) {
    next = nextOccurrence(rule, next);
  }

  if (!hasTime) return localDay(next);
  const withTime = new Date(next.getFullYear(), next.getMonth(), next.getDate(), base.getHours(), base.getMinutes());
  return timedValue(withTime);
}
