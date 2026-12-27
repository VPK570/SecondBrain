// Calendar events as the app uses them, and how they look at Google. Pure, so
// the API routes and the screens can share it.
import type { calendar_v3 } from "googleapis";
import { isAllDayValue } from "@/lib/recurrence";
import { normalizeEvent, SYNCED_TASK_PREFIX, type CalendarEvent } from "@/lib/schedule";

/** How long a task takes without an estimate, as on the calendar screen. */
const TASK_MINUTES = 30;
const MAX_TASK_MINUTES = 24 * 60;

/** Why an event can be seen here but not changed. */
export type EventLock =
  /** The calendar is shared with the user for reading only. */
  | "read-only"
  /** Someone else invited the user, so only they can change it. */
  | "invited"
  /** Google made it (birthdays, bookings read from Gmail). */
  | "google";

/** A CalendarEvent plus what the calendar screen needs to know before changing it. */
export interface CalendarItem extends CalendarEvent {
  lock?: EventLock;
  /** One occurrence of a repeating event. */
  repeats?: boolean;
  guests?: boolean;
}

/** A calendar whose events are shown. */
export interface CalendarSource {
  id: string;
  name: string;
  writable: boolean;
}

export interface EventTimes {
  /** "YYYY-MM-DD" when allDay, otherwise an ISO date-time. */
  start: string;
  /** Exclusive, like `CalendarEvent.end`. */
  end: string;
  allDay: boolean;
}

export interface NewEvent extends EventTimes {
  title: string;
  /** The user's main calendar when left out. */
  calendarId?: string;
}

export type EventPatch = Partial<NewEvent>;

/** The day `n` days after "YYYY-MM-DD". Counts in UTC, where every day has 24 hours. */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** True for a day that exists: "2026-02-30" has the right shape but doesn't. */
export function isRealDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^2[01]\d\d-\d\d-\d\d$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
}

/** Google calls it an owner or writer. Both may add and change events. */
export function canWrite(accessRole: string | null | undefined): boolean {
  return accessRole === "owner" || accessRole === "writer";
}

const EDITABLE_TYPES = ["default", "focusTime", "outOfOffice"];

function lockOf(raw: calendar_v3.Schema$Event, accessRole: string | null | undefined): EventLock | undefined {
  if (!canWrite(accessRole)) return "read-only";
  if (raw.eventType && EDITABLE_TYPES.indexOf(raw.eventType) === -1) return "google";
  if (raw.organizer && !raw.organizer.self && !raw.guestsCanModify) return "invited";
  return undefined;
}

/** Turns Google's event into ours. Null for cancelled or broken ones. */
export function toCalendarItem(
  raw: calendar_v3.Schema$Event,
  calendarId: string,
  accessRole: string | null | undefined
): CalendarItem | null {
  const event = normalizeEvent(raw, calendarId);
  if (!event) return null;
  const item: CalendarItem = event;
  const lock = lockOf(raw, accessRole);
  if (lock) item.lock = lock;
  if (raw.recurringEventId) item.repeats = true;
  if ((raw.attendees ?? []).some((guest) => !guest.self && !guest.resource)) item.guests = true;
  return item;
}

/**
 * Start and end for Google. Each end of an event has either a `date` (all day)
 * or a `dateTime`. The unused one is null, so that changing an existing event
 * from one kind to the other clears the old value.
 */
export function googleTimes({ start, end, allDay }: EventTimes): Pick<calendar_v3.Schema$Event, "start" | "end"> {
  if (allDay) {
    return {
      start: { date: start, dateTime: null, timeZone: null },
      end: { date: end, dateTime: null, timeZone: null },
    };
  }
  // The event keeps its own time zone. The moment is exact without one.
  return {
    start: { date: null, dateTime: new Date(start).toISOString() },
    end: { date: null, dateTime: new Date(end).toISOString() },
  };
}

const popup = (minutes: number) => ({ useDefault: false, overrides: [{ method: "popup", minutes }] });
const NO_REMINDERS = { useDefault: false, overrides: [] };

interface TaskEventOptions {
  /** The task's estimate. */
  minutes?: number | null;
  /** The Android app reminds about tasks itself, so Google stays silent. */
  quiet?: boolean;
}

/** The Google Calendar event for a task. */
export function taskEvent(title: string, dueDate: string, { minutes, quiet }: TaskEventOptions = {}): calendar_v3.Schema$Event {
  const summary = `${SYNCED_TASK_PREFIX}${title}`;
  if (isAllDayValue(dueDate)) {
    const day = dueDate.slice(0, 10);
    return {
      summary,
      // Google's end is the first moment after the event, so one day ends on the next.
      ...googleTimes({ start: day, end: shiftDay(day, 1), allDay: true }),
      reminders: quiet ? NO_REMINDERS : popup(0),
    };
  }
  const start = new Date(dueDate);
  const length = minutes && minutes > 0 && minutes <= MAX_TASK_MINUTES ? minutes : TASK_MINUTES;
  return {
    summary,
    start: { date: null, dateTime: start.toISOString(), timeZone: "UTC" },
    end: { date: null, dateTime: new Date(start.getTime() + length * 60_000).toISOString(), timeZone: "UTC" },
    reminders: quiet ? NO_REMINDERS : popup(30),
  };
}
