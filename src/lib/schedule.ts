// Pure helpers shared by the events API route (server) and the Today page (client).
import { isAllDayValue } from "@/lib/recurrence";

export interface CalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  /** "YYYY-MM-DD" when allDay, otherwise an ISO date-time. */
  start: string;
  /** Exclusive end: "YYYY-MM-DD" when allDay, otherwise an ISO date-time. */
  end: string;
  allDay: boolean;
  htmlLink: string | null;
  location: string | null;
}

/** The subset of a Google Calendar API event we read. */
export interface RawGoogleEvent {
  id?: string | null;
  status?: string | null;
  summary?: string | null;
  htmlLink?: string | null;
  location?: string | null;
  start?: { date?: string | null; dateTime?: string | null } | null;
  end?: { date?: string | null; dateTime?: string | null } | null;
}

/** Prefix the sync route puts on events it creates for tasks. */
export const SYNCED_TASK_PREFIX = "[SB] ";

export function normalizeEvent(raw: RawGoogleEvent, calendarId: string): CalendarEvent | null {
  if (!raw.id || raw.status === "cancelled") return null;
  const startDate = raw.start?.date ?? null;
  const startTime = raw.start?.dateTime ?? null;
  if (!startDate && !startTime) return null;
  const allDay = !!startDate && !startTime;
  const start = (allDay ? startDate : startTime) as string;
  const end = (allDay ? raw.end?.date : raw.end?.dateTime) ?? start;
  return {
    id: raw.id,
    calendarId,
    title: raw.summary?.trim() || "(No title)",
    start,
    end,
    allDay,
    htmlLink: raw.htmlLink ?? null,
    location: raw.location ?? null,
  };
}

/** Drop events that are mirrors of our own tasks, plus duplicates across calendars. */
export function dedupeEvents(events: CalendarEvent[], taskEventIds: Iterable<string>): CalendarEvent[] {
  const skip: Record<string, true> = {};
  const ids = Array.from(taskEventIds);
  for (let i = 0; i < ids.length; i++) skip[ids[i]] = true;
  const seen: Record<string, true> = {};
  return events.filter((e) => {
    if (skip[e.id] || e.title.startsWith(SYNCED_TASK_PREFIX)) return false;
    if (seen[e.id]) return false;
    seen[e.id] = true;
    return true;
  });
}

function localDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n));
}

/**
 * Whether an event touches the calendar day `day` ("YYYY-MM-DD"), in the
 * runtime's timezone, or in the zone with this Date#getTimezoneOffset() value.
 */
export function eventOnDay(e: CalendarEvent, day: string, tzOffsetMinutes?: number): boolean {
  if (e.allDay) {
    const end = e.end > e.start ? e.end : addDays(e.start, 1);
    return e.start <= day && day < end;
  }
  const [y, m, d] = day.split("-").map(Number);
  const dayStart =
    tzOffsetMinutes === undefined
      ? new Date(y, m - 1, d).getTime()
      : Date.UTC(y, m - 1, d) + tzOffsetMinutes * 60_000;
  const dayEnd =
    tzOffsetMinutes === undefined
      ? new Date(y, m - 1, d + 1).getTime()
      : Date.UTC(y, m - 1, d + 1) + tzOffsetMinutes * 60_000;
  const s = new Date(e.start).getTime();
  const en = Math.max(new Date(e.end).getTime(), s);
  // Zero-length events count if they start inside the day.
  return s === en ? s >= dayStart && s < dayEnd : s < dayEnd && en > dayStart;
}

export interface ScheduleTask {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
}

export type ScheduleItem =
  | { kind: "event"; key: string; allDay: boolean; sortAt: number; title: string; event: CalendarEvent }
  | { kind: "task"; key: string; allDay: false; sortAt: number; title: string; task: ScheduleTask };

/**
 * Events on `day` plus open tasks with a timed due date on `day`, ordered:
 * all-day events first, then by start time.
 */
export function buildSchedule(events: CalendarEvent[], tasks: ScheduleTask[], day: string): ScheduleItem[] {
  const items: ScheduleItem[] = [];
  for (const e of events) {
    if (!eventOnDay(e, day)) continue;
    items.push({
      kind: "event",
      key: `e:${e.calendarId}:${e.id}`,
      allDay: e.allDay,
      sortAt: e.allDay ? -1 : new Date(e.start).getTime(),
      title: e.title,
      event: e,
    });
  }
  for (const t of tasks) {
    if (t.status === "done" || !t.due_date || isAllDayValue(t.due_date)) continue;
    const at = new Date(t.due_date);
    if (localDay(at) !== day) continue;
    items.push({ kind: "task", key: `t:${t.id}`, allDay: false, sortAt: at.getTime(), title: t.title, task: t });
  }
  return items.sort((a, b) => a.sortAt - b.sortAt || a.title.localeCompare(b.title));
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
