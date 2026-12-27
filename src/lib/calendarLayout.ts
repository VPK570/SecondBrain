// Where things go on the calendar's hour grid. Pure. Moments are milliseconds,
// so events that cross midnight or a clock change need no special care.
import { eventInDays } from "@/lib/calendarAnswer";
import { shiftDay, type CalendarItem } from "@/lib/calendarEvent";
import { dayKey, dueDayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import type { Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";
import { clock, dayInText, dayName } from "@/lib/taskWhen";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const QUARTER = 15 * MINUTE;

/** Shorter things are drawn this tall, or they could not be read or tapped. */
export const MIN_BLOCK_MINUTES = 30;
/** How long a task takes when it has no estimate. The phone's reminders use the same number. */
export const TASK_MINUTES = 30;

export interface Span {
  start: number;
  end: number;
}

// ── Days ─────────────────────────────────────────────────────────────

/** The first moment of a day and of the next one. 23, 24 or 25 hours apart. */
export function daySpan(day: string): Span {
  return { start: parseLocalDate(day).getTime(), end: parseLocalDate(shiftDay(day, 1)).getTime() };
}

/** The Monday on or before `day`. */
export function mondayOf(day: string): string {
  return shiftDay(day, -((parseLocalDate(day).getDay() + 6) % 7));
}

export const daysFrom = (first: string, count: number) => Array.from({ length: count }, (_, i) => shiftDay(first, i));

/** Six weeks, Monday first, that hold the whole month of `day`. */
export const MONTH_DAYS = 42;
export const monthStart = (day: string) => mondayOf(`${day.slice(0, 7)}-01`);

/** The same date `n` months on, or that month's last day when it is shorter. */
export function shiftMonth(day: string, n: number): string {
  const { 0: y, 1: m, 2: d } = day.split("-").map(Number);
  const last = new Date(y, m - 1 + n + 1, 0);
  return dayKey(new Date(last.getFullYear(), last.getMonth(), Math.min(d, last.getDate())));
}

/** The month that is one swipe away near the start or end of a month, otherwise the same month. */
export function nearbyMonth(day: string): string {
  const date = Number(day.slice(8));
  return date <= 7 ? shiftMonth(day, -1) : date >= 22 ? shiftMonth(day, 1) : day;
}

// ── Hours ────────────────────────────────────────────────────────────

/**
 * One line of the grid. `starts` has the moment this hour begins on each day
 * shown, or null on a day whose clocks skip it.
 */
export type HourRow = (number | null)[];

/** The hours of one day by their number on the clock. An hour that comes twice has two starts. */
function hoursOf(day: string): number[][] {
  const { start, end } = daySpan(day);
  const hours: number[][] = Array.from({ length: 24 }, () => []);
  for (let at = start; at < end; at += HOUR) hours[new Date(at).getHours()].push(at);
  return hours;
}

/**
 * The lines for some days side by side: 24, or one more or fewer when the
 * clocks change. An hour that only one of the days has still gets a line.
 */
export function hourRows(days: string[]): HourRow[] {
  const perDay = days.map(hoursOf);
  const rows: HourRow[] = [];
  for (let hour = 0; hour < 24; hour++) {
    const times = Math.max(...perDay.map((hours) => hours[hour].length));
    for (let k = 0; k < times; k++) rows.push(perDay.map((hours) => hours[hour][k] ?? null));
  }
  return rows;
}

/** How far down a moment is, in lines. Moments outside the day land on its edges. */
export function lineAt(rows: HourRow[], column: number, moment: number): number {
  let bottom = 0;
  for (let i = 0; i < rows.length; i++) {
    const start = rows[i][column];
    if (start === null) continue;
    if (moment < start) return bottom;
    if (moment < start + HOUR) return i + (moment - start) / HOUR;
    bottom = i + 1;
  }
  return bottom;
}

/** The moment at a place on the grid: the reverse of `lineAt`. */
export function momentAt(rows: HourRow[], column: number, line: number): number {
  const at = Math.min(Math.max(line, 0), rows.length - 0.01);
  let row = Math.floor(at);
  let part = at - row;
  // An hour this day doesn't have: go to the next one.
  while (rows[row][column] === null && row < rows.length - 1) {
    row += 1;
    part = 0;
  }
  return (rows[row][column] ?? 0) + part * HOUR;
}

/** Every time zone is a whole number of quarters from UTC, so this is a quarter on the local clock too. */
export const snap = (moment: number) => Math.round(moment / QUARTER) * QUARTER;
export const snapUp = (moment: number) => Math.ceil(moment / QUARTER) * QUARTER;

// ── What is on a day ─────────────────────────────────────────────────

interface ItemBase extends Span {
  key: string;
  title: string;
  allDay: boolean;
}
export type GridItem =
  | (ItemBase & { kind: "event"; event: CalendarItem; done: false })
  | (ItemBase & { kind: "task"; task: Task; done: boolean });

export function taskMinutes(task: Pick<Task, "estimated_minutes">): number {
  return task.estimated_minutes && task.estimated_minutes > 0 ? task.estimated_minutes : TASK_MINUTES;
}

function eventItem(event: CalendarItem): GridItem {
  const base = { key: `e:${event.calendarId}:${event.id}`, kind: "event" as const, title: event.title, event, done: false as const };
  if (event.allDay) return { ...base, allDay: true, start: daySpan(event.start).start, end: parseLocalDate(event.end).getTime() };
  const start = new Date(event.start).getTime();
  return { ...base, allDay: false, start, end: Math.max(start, new Date(event.end).getTime()) };
}

function taskItem(task: Task, due: string): GridItem {
  const base = { key: `t:${task.id}`, kind: "task" as const, title: task.title, task, done: task.status === "done" };
  if (isAllDayValue(due)) return { ...base, allDay: true, ...daySpan(dueDayKey(due)) };
  const start = new Date(due).getTime();
  return { ...base, allDay: false, start, end: start + taskMinutes(task) * MINUTE };
}

/** Events and dated tasks as one kind of thing. */
export function toItems(events: CalendarItem[], tasks: Task[]): GridItem[] {
  const items = events.map(eventItem);
  tasks.forEach((task) => {
    if (task.due_date) items.push(taskItem(task, task.due_date));
  });
  return items.sort((a, b) => a.start - b.start || b.end - a.end || a.title.localeCompare(b.title));
}

export function isOnDay(item: GridItem, day: string): boolean {
  if (item.kind === "event") return eventInDays(item.event, day, 1);
  const { start, end } = daySpan(day);
  return item.start < end && item.end > start;
}

/** Which kinds of things each day has, for the dots under the dates. */
export function dayMarks(items: GridItem[], days: string[]): Record<string, { event: boolean; task: boolean }> {
  const marks: Record<string, { event: boolean; task: boolean }> = {};
  days.forEach((day) => {
    marks[day] = {
      event: items.some((item) => item.kind === "event" && isOnDay(item, day)),
      task: items.some((item) => item.kind === "task" && !item.done && isOnDay(item, day)),
    };
  });
  return marks;
}

// ── Overlaps ─────────────────────────────────────────────────────────

export interface Placed<T> {
  item: T;
  /** In lines from the top of the grid. */
  top: number;
  height: number;
  /** Things at the same time share the width: `lanes` of them, this one in `lane`, from 0. */
  lane: number;
  lanes: number;
}

/**
 * Places one day's timed things. Two that only touch keep the full width. Short
 * ones count as MIN_BLOCK_MINUTES, because that is how tall they are drawn.
 */
export function placeItems<T extends Span>(items: T[], rows: HourRow[], column: number): Placed<T>[] {
  const least = MIN_BLOCK_MINUTES / 60;
  const placed = items
    .map((item): Placed<T> => {
      // Near midnight there may be no room below, so it moves up instead.
      const top = Math.min(lineAt(rows, column, item.start), rows.length - least);
      return { item, top, height: Math.max(lineAt(rows, column, item.end) - top, least), lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.top - b.top || b.height - a.height);

  // A group is a run of things that overlap each other, directly or through another one.
  let group: Placed<T>[] = [];
  let laneEnds: number[] = [];
  const tiny = 1e-6;
  const closeGroup = () => {
    group.forEach((p) => (p.lanes = laneEnds.length));
    group = [];
    laneEnds = [];
  };
  placed.forEach((p) => {
    if (laneEnds.every((end) => end <= p.top + tiny)) closeGroup();
    const free = laneEnds.findIndex((end) => end <= p.top + tiny);
    p.lane = free === -1 ? laneEnds.length : free;
    laneEnds[p.lane] = p.top + p.height;
    group.push(p);
  });
  closeGroup();
  return placed;
}

// ── Dragging ─────────────────────────────────────────────────────────

/** How close to the edge a finger starts scrolling the page. */
const EDGE = 56;
const MAX_SPEED = 12;

/** Pixels to scroll each frame while dragging at `y` between two edges. Faster nearer the edge. */
export function edgeScroll(y: number, top: number, bottom: number): number {
  const speed = (depth: number) => Math.ceil(MAX_SPEED * Math.min(1, depth / EDGE));
  if (y < top + EDGE) return -speed(top + EDGE - y);
  if (y > bottom - EDGE) return speed(y - (bottom - EDGE));
  return 0;
}

// ── Words ────────────────────────────────────────────────────────────

/** "5:15 pm" */
export const timeText = (moment: number) => clock(new Date(moment));

/** "5 pm" on the hour. */
export const hourText = (moment: number) => timeText(moment).replace(":00", "");

/** "Today", "Tomorrow", "Yesterday" or "Fri 1 Jan". */
export const dayText = (day: string, today: string) => dayName(day, parseLocalDate(today));

/** "5:15 pm" when it is today, otherwise "tomorrow, 5:15 pm". For the middle of a sentence. */
export function whenText(moment: number, today: string): string {
  const day = dayKey(new Date(moment));
  return day === today ? timeText(moment) : `${dayInText(day, parseLocalDate(today))}, ${timeText(moment)}`;
}

/** "Sunday 27 December", or in the other lengths Intl knows. */
export const dateText = (day: string, options: Intl.DateTimeFormatOptions) =>
  parseLocalDate(day).toLocaleDateString("en-GB", options).replace(",", "");
