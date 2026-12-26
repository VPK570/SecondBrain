import type { calendar_v3 } from "googleapis";
import { isAllDayValue } from "@/lib/recurrence";

const HOUR_MS = 60 * 60 * 1000;

function dayAfter(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/**
 * The Google Calendar event for a task. Each end of an event has either a
 * `date` (all day) or a `dateTime`. The unused one is null, so that changing an
 * existing event from one kind to the other clears the old value.
 */
export function taskEvent(title: string, dueDate: string): calendar_v3.Schema$Event {
  const summary = `[SB] ${title}`;
  if (isAllDayValue(dueDate)) {
    const day = dueDate.slice(0, 10);
    return {
      summary,
      start: { date: day, dateTime: null, timeZone: null },
      // Google's end is the first moment after the event, so one day ends on the next.
      end: { date: dayAfter(day), dateTime: null, timeZone: null },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 0 }] },
    };
  }
  const start = new Date(dueDate);
  return {
    summary,
    start: { date: null, dateTime: start.toISOString(), timeZone: "UTC" },
    end: { date: null, dateTime: new Date(start.getTime() + HOUR_MS).toISOString(), timeZone: "UTC" },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
  };
}
