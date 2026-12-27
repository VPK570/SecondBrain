// The add and edit form of the calendar: what the fields hold, and what they mean. Pure.
import { shiftDay, type CalendarItem, type EventTimes } from "@/lib/calendarEvent";
import { daySpan } from "@/lib/calendarLayout";
import { dayKey } from "@/lib/dates";

const MINUTE = 60_000;

export interface Draft {
  title: string;
  allDay: boolean;
  /** "YYYY-MM-DD" and "HH:MM", as date and time inputs use them. */
  startDay: string;
  startTime: string;
  /** For an all-day event the last day, which people expect, not the day after it. */
  endDay: string;
  endTime: string;
  calendarId: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

function clock(moment: number) {
  const at = new Date(moment);
  return { day: dayKey(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
}

function momentOf(day: string, time: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
}

function withSpan(draft: Draft, start: number, end: number): Draft {
  const from = clock(start);
  const to = clock(end);
  return { ...draft, startDay: from.day, startTime: from.time, endDay: to.day, endTime: to.time };
}

/** An empty form that starts at `start` and takes `minutes`. */
export function newDraft(start: number, minutes: number, calendarId = "primary"): Draft {
  const blank = { title: "", allDay: false, startDay: "", startTime: "", endDay: "", endTime: "", calendarId };
  return withSpan(blank, start, start + minutes * MINUTE);
}

export function draftOf(event: CalendarItem): Draft {
  const { title, calendarId, allDay } = event;
  if (!allDay) {
    const blank = { title, calendarId, allDay, startDay: "", startTime: "", endDay: "", endTime: "" };
    return withSpan(blank, new Date(event.start).getTime(), new Date(event.end).getTime());
  }
  const last = event.end > event.start ? shiftDay(event.end, -1) : event.start;
  // The times are for when "All day" is turned off.
  return { title, calendarId, allDay, startDay: event.start, startTime: "09:00", endDay: last, endTime: "10:00" };
}

export function draftSpan(draft: Draft): { start: number; end: number } {
  return { start: momentOf(draft.startDay, draft.startTime), end: momentOf(draft.endDay, draft.endTime) };
}

export const draftMinutes = (draft: Draft) => {
  const { start, end } = draftSpan(draft);
  return Math.round((end - start) / MINUTE);
};

/** Changes the start and moves the end along, so it keeps its length. Emptied fields are ignored. */
export function moveStart(draft: Draft, change: { startDay?: string; startTime?: string }): Draft {
  const startDay = change.startDay || draft.startDay;
  const startTime = change.startTime || draft.startTime;
  if (draft.allDay) {
    const days = Math.round((daySpan(draft.endDay).start - daySpan(draft.startDay).start) / (24 * 60 * MINUTE));
    return { ...draft, startDay, startTime, endDay: shiftDay(startDay, Math.max(0, days)) };
  }
  const start = momentOf(startDay, startTime);
  return withSpan(draft, start, start + Math.max(0, draftMinutes(draft)) * MINUTE);
}

export function setMinutes(draft: Draft, minutes: number): Draft {
  const { start } = draftSpan(draft);
  return withSpan(draft, start, start + minutes * MINUTE);
}

/** Switches between all day and timed. An end that would come before the start is put right. */
export function setAllDay(draft: Draft, allDay: boolean): Draft {
  const next = { ...draft, allDay };
  const wrong = allDay ? next.endDay < next.startDay : draftMinutes(next) <= 0;
  if (!wrong) return next;
  return allDay ? { ...next, endDay: next.startDay } : setMinutes(next, 60);
}

/** What is wrong with the form, in the words shown under the field. */
export function draftProblem(draft: Draft): { field: "title" | "end"; message: string } | null {
  if (!draft.title.trim()) return { field: "title", message: "Give it a name." };
  const backwards = draft.allDay ? draft.endDay < draft.startDay : draftMinutes(draft) <= 0;
  return backwards ? { field: "end", message: "It has to end after it starts." } : null;
}

/** The times to save. */
export function draftTimes(draft: Draft): EventTimes {
  if (draft.allDay) return { start: draft.startDay, end: shiftDay(draft.endDay, 1), allDay: true };
  const { start, end } = draftSpan(draft);
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString(), allDay: false };
}

/** Only what the user changed, so that saving touches nothing else in Google. Null when nothing did. */
export function draftChanges(event: CalendarItem, draft: Draft) {
  const before = draftOf(event);
  const times = draftTimes(draft);
  const old = draftTimes(before);
  const sameTimes = times.start === old.start && times.end === old.end && times.allDay === old.allDay;
  const patch = {
    ...(draft.title.trim() !== event.title && { title: draft.title.trim() }),
    ...(!sameTimes && times),
    ...(draft.calendarId !== event.calendarId && { calendarId: draft.calendarId }),
  };
  return Object.keys(patch).length ? patch : null;
}
