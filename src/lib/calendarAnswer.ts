// What /api/google-calendar/events answered for a stretch of days, and how an
// edit changes it before Google has confirmed it. Pure.
import { shiftDay, type CalendarItem, type CalendarSource } from "@/lib/calendarEvent";
import { parseLocalDate } from "@/lib/parseLocalDate";
import type { CalendarEvent } from "@/lib/schedule";

export interface CalendarAnswer {
  connected: boolean;
  /** The first day ("YYYY-MM-DD") and how many days were asked for. */
  day: string;
  days: number;
  events: CalendarItem[];
  calendars: CalendarSource[];
}

/** Whether any part of the event falls in the `days` local days from `day`. */
export function eventInDays(event: CalendarEvent, day: string, days: number): boolean {
  const after = shiftDay(day, days);
  if (event.allDay) {
    const end = event.end > event.start ? event.end : shiftDay(event.start, 1);
    return event.start < after && end > day;
  }
  const from = parseLocalDate(day).getTime();
  const to = parseLocalDate(after).getTime();
  const start = new Date(event.start).getTime();
  const end = new Date(event.end).getTime();
  return start < to && (end > from || start >= from);
}

export const sameEvent = (a: CalendarEvent, b: CalendarEvent) => a.id === b.id && a.calendarId === b.calendarId;

/** The answer without `old`, and with `next` if it falls in these days. */
export function changeAnswer(answer: CalendarAnswer, old: CalendarItem | null, next: CalendarItem | null): CalendarAnswer {
  let events = old ? answer.events.filter((e) => !sameEvent(e, old)) : answer.events;
  if (next && answer.connected && eventInDays(next, answer.day, answer.days)) events = events.concat(next);
  return { ...answer, events };
}

/**
 * What earlier answers know about these days, for when Google can't be asked.
 * Takes the one that has the first day and reaches the furthest, because the
 * same days are never asked for in the same stretch the next morning.
 */
export function answerFrom(answers: CalendarAnswer[], day: string, days: number): CalendarAnswer | undefined {
  const endOf = (answer: CalendarAnswer) => shiftDay(answer.day, answer.days);
  const best = answers
    .filter((answer) => answer.day <= day && endOf(answer) > day)
    .sort((a, b) => (endOf(a) < endOf(b) ? 1 : -1))[0];
  return best && { ...best, day, days, events: best.events.filter((event) => eventInDays(event, day, days)) };
}

/** Days kept on the device before and after today. Older ones would fill it up. */
const KEEP_BEFORE = 45;
const KEEP_AFTER = 75;

/** Whether a saved stretch starting on `day` is too far from `today` to keep. */
export function isTooFarToKeep(day: string, today: string): boolean {
  return day < shiftDay(today, -KEEP_BEFORE) || day > shiftDay(today, KEEP_AFTER);
}
