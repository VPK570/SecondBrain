// What the laptop's home page shows: the day as a line, where the sun is, and
// what is coming up. Pure, like timeline.ts, which sorts the day itself.

import { dayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import type { Habit } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";
import { SYNCED_TASK_PREFIX, type CalendarEvent } from "@/lib/schedule";
import { clock, deadlineDay, plannedFor } from "@/lib/taskWhen";
import {
  daysBetween,
  deadlineItems,
  placeTask,
  taskMinutes,
  type AgendaItem,
  type Day,
  type DayInput,
  type HabitItem,
} from "@/lib/timeline";

const MINUTE = 60_000;

// ── The day as a line ────────────────────────────────────────────────

/** The line runs from 7 am to 11 pm, and further when something is earlier or later. */
const FIRST_HOUR = 7;
const LAST_HOUR = 23;
/** Boxes that overlap stand on top of each other, up to this many. */
const LEVELS = 3;
/** The least room a box takes, or a five-minute call would be a hairline. */
const MIN_WIDTH = 0.013;

export interface Box {
  item: AgendaItem;
  /** Where it starts and how long it is, as a part of the line: 0 to 1. */
  left: number;
  width: number;
  /** 0 stands on the ground. */
  level: number;
  state: "over" | "late" | "now" | "ahead";
}

export interface DayLine {
  /** Where `now` is, from 0 to 1. */
  now: number;
  hours: { left: number; label: string }[];
  boxes: Box[];
}

/** Everything today that has a time, laid out from left to right. */
export function dayLine(day: Day, now: Date): DayLine {
  const hour = (h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), h).getTime();
  const midnight = hour(0);
  const nextMidnight = hour(24);
  const at = now.getTime();

  const seen: Record<string, true> = {};
  const timed = day.upNext
    .concat(day.earlier, day.overdue)
    .filter((item) => {
      if (item.start === null || seen[item.key]) return false;
      seen[item.key] = true;
      return item.start < nextMidnight && (item.end ?? item.start) >= midnight;
    })
    .map((item) => ({
      item,
      start: Math.max(item.start!, midnight),
      end: Math.min(Math.max(item.end ?? 0, item.start!), nextMidnight),
    }))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  let first = Math.min(FIRST_HOUR, now.getHours());
  let last = Math.max(LAST_HOUR, now.getHours() + 1);
  timed.forEach(({ start, end }) => {
    while (first > 0 && hour(first) > start) first--;
    while (last < 24 && hour(last) < end) last++;
  });
  const from = hour(first);
  const length = hour(last) - from;
  const place = (ms: number) => (ms - from) / length;

  // The end of the last box on each level.
  const ends: number[] = [];
  const boxes = timed.map(({ item, start, end }): Box => {
    const width = Math.max(MIN_WIDTH, place(end) - place(start));
    const left = Math.min(place(start), 1 - width);
    let level = 0;
    while (level < LEVELS - 1 && ends[level] > left + 1e-6) level++;
    ends[level] = Math.max(ends[level] ?? 0, left + width);
    const late = item.source === "task" && !item.done && item.end !== null && item.end <= at;
    const state = late ? "late" : item.done || end <= at ? "over" : start <= at ? "now" : "ahead";
    return { item, left, width, level, state };
  });

  const hours: DayLine["hours"] = [];
  for (let h = first + (first % 2); h <= last; h += 2) {
    const left = place(hour(h));
    // A label at the very edge would be cut off.
    if (left > 0.02 && left < 0.98) hours.push({ left, label: `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}` });
  }
  return { now: place(at), hours, boxes };
}

export interface Tag {
  box: Box;
  row: number;
  /** Written to the left of its line, because it would run off the right edge. */
  flip: boolean;
}

export const TAG_ROWS = 4;
/** Longer names are cut off. */
export const TAG_MAX_WIDTH = 240;
const LETTER = 8.4;

/** Names for what is still ahead, in as few rows as fit in `width` pixels. The rare ones left over have none. */
export function dayTags(boxes: Box[], width: number): Tag[] {
  const rows: [number, number][][] = [];
  const tags: Tag[] = [];
  boxes.forEach((box) => {
    if (box.state !== "ahead") return;
    const x = box.left * width;
    // Its time, its name, and a gap before the next one.
    const room = Math.min(TAG_MAX_WIDTH, (box.item.title.length + 6) * LETTER) + 16;
    const flip = x + room > width;
    const span: [number, number] = flip ? [x - room, x + 3] : [x, x + room];
    let row = 0;
    while (rows[row]?.some(([a, b]) => span[0] < b && a < span[1])) row++;
    if (row >= TAG_ROWS) return;
    (rows[row] ?? (rows[row] = [])).push(span);
    tags.push({ box, row, flip });
  });
  return tags;
}

// ── The sky ──────────────────────────────────────────────────────────

const SUNRISE = 6;
const SUNSET = 19;

/** Sun or moon, and how high it stands: 0 at the ground, 1 at the top. */
export function sky(now: Date): { night: boolean; height: number } {
  const hours = now.getHours() + now.getMinutes() / 60;
  const night = hours < SUNRISE || hours >= SUNSET;
  const day = SUNSET - SUNRISE;
  const done = night ? ((hours - SUNSET + 24) % 24) / (24 - day) : (hours - SUNRISE) / day;
  return { night, height: Math.sin(Math.PI * done) };
}

/** Where star number `i` is, in percent. They look scattered, never bunch up, and are the same every time. */
export const starSpot = (i: number) => ({ left: (i * 75.4878 + 21) % 100, top: (i * 56.984 + 9) % 100 });

// ── Coming up ────────────────────────────────────────────────────────

/** Days of calendar the home page loads. */
export const GLANCE_DAYS = 7;
/** Deadlines, exams and planned tasks show up this many days ahead. */
const SOON_DAYS = 14;

/** "Today", "Tomorrow", "Fri" within a week, "11 Jan" after that. */
export function shortDay(day: string, now: Date): string {
  const days = daysBetween(dayKey(now), day);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  const date = parseLocalDate(day);
  if (Math.abs(days) < 7) return date.toLocaleDateString("en-GB", { weekday: "short" });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export interface SoonItem {
  key: string;
  title: string;
  kind: "task" | "event";
  day: string;
  /** When, in a word or two. */
  at: string;
  /** What a click opens: this task, or a page. */
  task?: Task;
  page: "calendar" | "study" | "tasks";
}

/** The first day after today that an open task is about. */
function nextDay(task: Task, now: Date): string | null {
  if (task.status === "done" || placeTask(task, now)) return null;
  const today = dayKey(now);
  if (task.snoozed_until && dayKey(new Date(task.snoozed_until)) > today) return dayKey(new Date(task.snoozed_until));
  const days = [plannedFor(task), deadlineDay(task)].filter((day): day is string => day !== null && day > today);
  return days.sort()[0] ?? null;
}

type SoonEvent = CalendarEvent & { repeats?: boolean };

/**
 * What the next days bring, soonest first: tasks, deadlines, exams and events.
 * Things to do today are on the page already. Repeating events are left out, or
 * a timetable would push everything else off the list.
 */
export function comingUp(input: Omit<DayInput, "events"> & { events?: SoonEvent[] }, limit = 8): SoonItem[] {
  const { now } = input;
  const today = dayKey(now);
  const items: SoonItem[] = [];

  deadlineItems(input, today, SOON_DAYS).forEach(({ key, title, day, days, assignment }) => {
    // One due today or earlier is something to do now.
    if (assignment && days <= 0) return;
    items.push({ key, title, kind: "event", day, at: shortDay(day, now), page: "study" });
  });

  input.tasks.forEach((task) => {
    const day = nextDay(task, now);
    if (!day || daysBetween(today, day) > SOON_DAYS) return;
    items.push({ key: `task:${task.id}`, title: task.title, kind: "task", day, at: shortDay(day, now), task, page: "tasks" });
  });

  (input.events ?? []).forEach((event) => {
    if (event.title.startsWith(SYNCED_TASK_PREFIX) || event.repeats) return;
    const start = event.allDay ? event.start.slice(0, 10) : dayKey(new Date(event.start));
    const running = event.allDay && start <= today && today < event.end.slice(0, 10);
    if (start <= today && !running) return;
    const day = running ? today : start;
    items.push({
      key: `event:${event.calendarId}:${event.id}`,
      title: event.title,
      kind: "event",
      day,
      at: running ? "All day" : shortDay(day, now),
      page: "calendar",
    });
  });

  return items.sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title)).slice(0, limit);
}

/** Today's habits, done or not, in the order they were made. A tick doesn't move them. */
export function habitsToday(day: Day, habits: Habit[]): HabitItem[] {
  const order = (item: HabitItem) => habits.findIndex((habit) => habit.id === item.habit.id);
  return day.upNext
    .concat(day.earlier)
    .filter((item): item is HabitItem => item.source === "habit")
    .sort((a, b) => order(a) - order(b));
}

// ── The focus timer ──────────────────────────────────────────────────

export interface FocusPlan {
  /** Milliseconds: when the time for it is up. */
  end: number;
  minutes: number;
  /** After "left": "until 5:00 pm" or "of about 30 min". */
  text: string;
}

/** How long to focus: until the task's own time is over, or its estimate counted from the start. */
export function focusPlan(task: Pick<Task, "estimated_minutes"> | null, slotEnd: number | null, since: number): FocusPlan {
  if (slotEnd !== null && slotEnd - since >= MINUTE) {
    return { end: slotEnd, minutes: Math.round((slotEnd - since) / MINUTE), text: `until ${clock(new Date(slotEnd))}` };
  }
  const minutes = taskMinutes(task ?? { estimated_minutes: null });
  return { end: since + minutes * MINUTE, minutes, text: `of about ${minutes} min` };
}
