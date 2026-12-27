// What the user already has, in one shape, and what moving it means.
import type { CalendarItem } from "@/lib/calendarEvent";
import type { Task } from "@/lib/queries";
import { dayKey, dueDayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { isAllDayValue } from "@/lib/recurrence";
import { eventOnDay, type CalendarEvent } from "@/lib/schedule";
import type { SmartContext, ThingRef, When } from "./types";
import { addDays, atTime, dueAt, minutesOf } from "./when";

export interface Thing extends ThingRef {
  at: When;
  task?: Task;
  event?: CalendarItem;
}

/** The day a task is planned for, with its time if it has one that day. */
export function taskWhen(task: Pick<Task, "due_date" | "scheduled_for">): When {
  const due = task.due_date ? dueDayKey(task.due_date) : null;
  const day = task.scheduled_for?.slice(0, 10) ?? due;
  const timed = task.due_date && day === due && !isAllDayValue(task.due_date);
  return { day, minutes: timed ? minutesOf(new Date(task.due_date!)) : null };
}

export function eventWhen(event: CalendarEvent): When {
  if (event.allDay) return { day: event.start.slice(0, 10), minutes: null };
  const at = new Date(event.start);
  return { day: dayKey(at), minutes: minutesOf(at) };
}

const sortKey = ({ at }: Thing) => `${at.day ?? "9999-99-99"} ${String(at.minutes ?? 1440).padStart(4, "0")}`;
/** Soonest first, then things without a time that day, then things without a day. */
export const bySoonest = (a: Thing, b: Thing) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

export const isSnoozed = (task: Task, now: Date) => Boolean(task.snoozed_until && new Date(task.snoozed_until) > now);

export function openTasks(ctx: SmartContext): Thing[] {
  return ctx.tasks
    .filter((t) => t.status !== "done")
    .map((task): Thing => ({ kind: "task", id: task.id, title: task.title, at: taskWhen(task), task }))
    .sort(bySoonest);
}

export function allEvents(ctx: SmartContext): Thing[] {
  return ctx.events
    .map((event): Thing => ({ kind: "event", id: event.id, title: event.title, at: eventWhen(event), event }))
    .sort(bySoonest);
}

/** Events that aren't over. Of a weekly class, only the next one. */
export function nextEvents(ctx: SmartContext): Thing[] {
  const today = dayKey(ctx.now);
  const seen: Record<string, true> = {};
  return allEvents(ctx).filter(({ title, event }) => {
    const over = event!.allDay ? event!.end <= today && event!.start < today : new Date(event!.end) <= ctx.now;
    const name = title.toLowerCase();
    if (over || seen[name]) return false;
    return (seen[name] = true);
  });
}

export const allHabits = (ctx: SmartContext): Thing[] =>
  ctx.habits.map((h) => ({ kind: "habit", id: h.id, title: h.name, at: { day: null, minutes: null } }));

export const allNotes = (ctx: SmartContext): Thing[] =>
  ctx.notes.map((n) => ({ kind: "note", id: n.id, title: n.title || n.body.slice(0, 80), at: { day: null, minutes: null } }));

export function habitCount(ctx: SmartContext, habitId: string, day: string): number {
  return ctx.habitLogs.reduce((sum, l) => (l.habit_id === habitId && l.logged_date === day ? sum + l.count : sum), 0);
}

export const habitDone = (ctx: SmartContext, habit: { id: string; target_count: number }, day: string) =>
  habitCount(ctx, habit.id, day) >= Math.max(1, habit.target_count);

/** Everything planned for one day: events and open tasks, soonest first. */
export function thingsOn(ctx: SmartContext, day: string): Thing[] {
  const events = allEvents(ctx).filter((t) => eventOnDay(t.event!, day));
  const tasks = openTasks(ctx).filter((t) => t.at.day === day && !isSnoozed(t.task!, ctx.now));
  return events.concat(tasks).sort(bySoonest);
}

export type TaskMove = { due_date?: string | null; scheduled_for?: string | null };

/** What to write to a task so that it moves to `to`. What `to` leaves out stays as it was. */
export function moveTaskTo(task: Pick<Task, "due_date" | "scheduled_for">, to: When, now: Date): TaskMove {
  const due = task.due_date ? dueDayKey(task.due_date) : null;
  const planned = task.scheduled_for?.slice(0, 10) ?? null;

  // Planning an essay for tomorrow must not move Friday's deadline.
  if (to.day && to.minutes === null && planned && planned !== due && (!due || to.day <= due)) return { scheduled_for: to.day };

  const minutes = to.minutes ?? (task.due_date && !isAllDayValue(task.due_date) ? minutesOf(new Date(task.due_date)) : null);
  const day = to.day ?? laterDay(due ?? planned, minutes, now);
  const move: TaskMove = { due_date: minutes === null ? day : dueAt(day, minutes) };
  if (planned) move.scheduled_for = day;
  return move;
}

/** The day something already has, or the next one on which the time is still ahead. */
function laterDay(day: string | null, minutes: number | null, now: Date): string {
  const today = dayKey(now);
  const from = day && day >= today ? day : today;
  return minutes !== null && atTime(from, minutes) <= now ? dayKey(addDays(now, 1)) : from;
}

const HOUR = 3_600_000;

/** The same for a calendar event, which keeps its length. */
export function moveEventTo(event: CalendarEvent, to: When, now: Date): Pick<CalendarEvent, "start" | "end" | "allDay"> {
  const from = eventWhen(event);
  const minutes = to.minutes ?? from.minutes;
  if (minutes === null) {
    const day = to.day ?? from.day!;
    const length = Math.round((parseLocalDate(event.end.slice(0, 10)).getTime() - parseLocalDate(from.day!).getTime()) / (24 * HOUR));
    return { start: day, end: dayKey(addDays(parseLocalDate(day), Math.max(1, length))), allDay: true };
  }
  const start = atTime(to.day ?? laterDay(from.day, minutes, now), minutes);
  const length = event.allDay ? HOUR : Math.max(0, new Date(event.end).getTime() - new Date(event.start).getTime());
  return { start: start.toISOString(), end: new Date(start.getTime() + length).toISOString(), allDay: false };
}
