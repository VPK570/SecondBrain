// Answers everyday questions from the rows on this device.
import { freeSlots } from "@/lib/calendarSlots";
import { dayKey } from "@/lib/dates";
import { buildDay, durationText, lateSince, priorityRank, taskMinutes, whatFits, type AgendaItem, type TaskItem } from "@/lib/timeline";
import { findThings, pickThing, wordsOf } from "./match";
import { readRange, type Range } from "./range";
import { allHabits, eventWhen, habitDone, isSnoozed, nextEvents, openTasks, taskWhen, thingsOn, type Thing } from "./things";
import type { AnswerPlan, SmartContext, ThingRef } from "./types";
import { addDays, atTime, clock, dayText, dueText, readAmount, whenText } from "./when";

const SHOWN = 8;
const MINUTE = 60_000;

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const start = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const onlyToday = (ctx: SmartContext) => ({ days: [dayKey(ctx.now)] }) as Range;
const refOf = (item?: Thing): ThingRef | undefined => (item?.kind === "task" ? { kind: "task", id: item.id, title: item.title } : undefined);

function answer(title: string, lines: (string | false | null | undefined)[] = [], open?: ThingRef): AnswerPlan {
  const plan: AnswerPlan = { kind: "answer", title, lines: lines.filter((l): l is string => Boolean(l)) };
  if (open) plan.open = open;
  return plan;
}

function listed(lines: string[]): string[] {
  return lines.length <= SHOWN ? lines : lines.slice(0, SHOWN - 1).concat(`and ${lines.length - SHOWN + 1} more`);
}

/** A list that hasn't loaded must not be answered as if it were empty. */
function missing(ctx: SmartContext, list: keyof SmartContext["ready"], name: string): AnswerPlan | null {
  return ctx.ready[list] ? null : answer(`I can't see your ${name} yet`, ["They haven't loaded. Try again in a moment."]);
}

/** What to add when the calendar couldn't be looked at for these days, or null when it could. */
function calendarGap(ctx: SmartContext, range: Range): string | null {
  if (ctx.calendarConnected === false) return "Your calendar isn't connected, so this is only from your tasks.";
  if (!ctx.ready.events || ctx.calendarConnected === null) return "I couldn't load your calendar, so this is only from your tasks.";
  const today = dayKey(ctx.now);
  const ahead = range.days.filter((day) => day >= today);
  if (ahead.some((day) => day < ctx.eventsFrom || day >= ctx.eventsUntil)) return "I can't see your calendar that far, so this is only from your tasks.";
  return null;
}

// ── Free time ────────────────────────────────────────────────────────

interface Block {
  title: string;
  from: Date;
  to: Date;
  item: Thing;
}

/** Things with a time on these days, in order. */
function blocksOn(ctx: SmartContext, days: string[]): Block[] {
  const seen: Record<string, true> = {};
  const out: Block[] = [];
  days.forEach((day) =>
    thingsOn(ctx, day).forEach((item) => {
      const key = item.kind + item.id;
      if (seen[key] || item.at.minutes === null) return;
      seen[key] = true;
      const from = item.event ? new Date(item.event.start) : atTime(item.at.day!, item.at.minutes);
      const to = item.event ? new Date(item.event.end) : new Date(from.getTime() + taskMinutes(item.task!) * MINUTE);
      out.push({ title: item.title, from, to, item });
    })
  );
  return out.sort((a, b) => a.from.getTime() - b.from.getTime());
}

const allDayOn = (ctx: SmartContext, days: string[]) => {
  const titles: string[] = [];
  days.forEach((day) => thingsOn(ctx, day).forEach((t) => t.event?.allDay && titles.indexOf(t.title) === -1 && titles.push(t.title)));
  return titles;
};

function freeTime(ctx: SmartContext, asked: Range): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  if (asked.days.length > 1) return agenda(ctx, asked);
  // Nobody asks whether they are free at 4 in the morning.
  const whole = !asked.part && asked.days.length === 1;
  const from = new Date(Math.max(whole ? atTime(asked.days[0], 8 * 60).getTime() : asked.from.getTime(), ctx.now.getTime()));
  const to = whole ? atTime(asked.days[0], 22 * 60) : asked.to;
  const { label } = asked;
  if (to <= from) return answer("That time is already over");

  const busy = blocksOn(ctx, asked.days).filter((b) => b.to > from && b.from < to);
  const gap = calendarGap(ctx, asked);
  const allDay = allDayOn(ctx, asked.days);
  const also = allDay.length > 0 && `All day: ${allDay.join(", ")}.`;
  if (!busy.length) return answer(gap ? `No tasks ${label}` : `You're free ${label}`, [also, gap]);

  const things = listed(busy.map((b) => `${clock(b.from)} to ${clock(b.to)}, ${b.title}`));
  if (asked.moment) return answer(`You have ${busy[0].title} then`, things.concat(gap ?? []));

  const free: string[] = [];
  let at = from;
  busy.concat({ title: "", from: to, to, item: busy[0].item }).forEach((b) => {
    if (b.from.getTime() - at.getTime() >= 15 * MINUTE) free.push(`${clock(at)} to ${clock(b.from)}`);
    if (b.to > at) at = b.to;
  });
  return answer(free.length ? `Partly free ${label}` : `You're busy ${label}`, things.concat(free.length ? `Free ${free.join(" and ")}.` : [], also || [], gap ?? []));
}

/** "When do I have two hours free this week?" */
function roomFor(ctx: SmartContext, minutes: number, range: Range | null): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  const { now } = ctx;
  const days = (range?.days ?? [0, 1, 2].map((n) => dayKey(addDays(now, n)))).filter((day) => day >= dayKey(now));
  if (!days.length) return answer("That time is already over");
  const busy = blocksOn(ctx, days).map((b) => ({ start: b.from.getTime(), end: b.to.getTime() }));
  const from = Math.max(now.getTime(), range?.part ? range.from.getTime() : atTime(days[0], 0).getTime());
  const slots = freeSlots({ busy, from, minutes, days: days.length }).filter((at) => !range?.part || at + minutes * MINUTE <= range.to.getTime());
  const long = durationText(minutes);
  const gap = calendarGap(ctx, { days } as Range);
  if (!slots.length) return answer(`No ${long} free ${range?.label ?? "in the next three days"}`, [gap]);
  return answer(`You have ${long} free`, [...listed(slots.map((at) => `${start(dayText(dayKey(new Date(at)), now))} at ${clock(new Date(at))}`)), ...(gap ? [gap] : [])]);
}

// ── What to do ───────────────────────────────────────────────────────

// The same day that Today shows, so the box and the card there never disagree.
const todayOf = (ctx: SmartContext) => buildDay({ now: ctx.now, tasks: ctx.tasks, events: ctx.events, habits: ctx.habits, logs: ctx.habitLogs });

const itemRef = (item: AgendaItem): ThingRef | undefined => (item.source === "task" ? { kind: "task", id: item.task.id, title: item.title } : undefined);
const clockAt = (ms: number) => clock(new Date(ms));

function why({ task }: TaskItem, ctx: SmartContext): string {
  const today = dayKey(ctx.now);
  const day = lateSince(task);
  if (!day) return "";
  if (day < today) return `It's been waiting since ${dayText(day, ctx.now)}.`;
  return day === today ? "It's planned for today." : `It's due ${dayText(day, ctx.now)}.`;
}

/** "Am I free now?" */
function freeNow(ctx: SmartContext): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  const { now: current, next } = todayOf(ctx);
  const gap = calendarGap(ctx, onlyToday(ctx));
  if (current) return answer(`You have ${current.title} until ${clockAt(current.end!)}`, [gap], itemRef(current));
  return answer(next ? `You're free until ${clockAt(next.start!)}` : "You're free for the rest of today", [next && `Then ${next.title}.`, gap]);
}

/** Tasks for later or for no day in particular, for when today has nothing left. */
function laterTasks(ctx: SmartContext): TaskItem[] {
  const today = dayKey(ctx.now);
  return openTasks(ctx)
    .filter(({ at, task }) => (!at.day || at.day > today) && !isSnoozed(task!, ctx.now))
    .sort((a, b) => priorityRank(a.task!) - priorityRank(b.task!))
    .map(({ id, title, task }): TaskItem => ({ source: "task", key: `task:${id}`, title, start: null, end: null, done: false, task: task! }));
}

/** "What should I do now?" and "what fits in 30 minutes?" */
function whatNow(ctx: SmartContext, minutes: number | null): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  const now = ctx.now.getTime();
  const day = todayOf(ctx);
  const { now: current, next } = day;
  const calendar = calendarGap(ctx, onlyToday(ctx));

  if (current && minutes === null) {
    const left = Math.max(1, Math.ceil((current.end! - now) / MINUTE));
    return answer(current.title, [`${durationText(left)} left.`, next && `Then ${next.title} at ${clockAt(next.start!)}.`, calendar], itemRef(current));
  }

  const gap = minutes ?? (next ? Math.ceil((next.start! - now) / MINUTE) : Infinity);
  const later = laterTasks(ctx);
  const all = whatFits(day, Infinity).concat(later);
  const fits = whatFits(day, gap).concat(later.filter((item) => taskMinutes(item.task) <= gap));
  // With a length given, fill it. Otherwise the first one for today.
  const pick = minutes === null ? fits[0] : fits.slice(0, 6).sort((a, b) => taskMinutes(b.task) - taskMinutes(a.task))[0];
  const time = minutes !== null ? `You have ${durationText(minutes)}.` : next ? `You're free until ${clockAt(next.start!)}, then ${next.title}.` : "Nothing else has a time today.";

  if (pick) {
    const takes = pick.task.estimated_minutes ? `It takes about ${durationText(pick.task.estimated_minutes)}.` : "";
    return answer(minutes === null ? pick.title : `${pick.title} fits`, [why(pick, ctx), takes, time, calendar], itemRef(pick));
  }
  if (all.length) return answer("Nothing short enough fits", [time, `${all[0].title} is the first one after that.`, calendar], itemRef(all[0]));
  return answer(next ? `Free until ${clockAt(next.start!)}` : "You're clear for now", [next && `${next.title} is next.`, calendar]);
}

// ── Lists of things ──────────────────────────────────────────────────

const lineOf = (item: Thing) => (item.at.minutes !== null ? `${clock(item.at.minutes)}, ${item.title}` : item.event ? `All day, ${item.title}` : `Any time, ${item.title}`);

/** "What's on tomorrow?" */
function agenda(ctx: SmartContext, range: Range, only?: "event" | "task"): AnswerPlan {
  const wait = only === "event" ? null : missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  const { now } = ctx;
  const today = dayKey(now);
  const gap = calendarGap(ctx, range);
  if (only === "event" && gap) return answer("I can't see your calendar for that", [ctx.calendarConnected === false ? "Connect Google Calendar in Settings first." : "Try again in a moment."]);

  const seen: Record<string, true> = {};
  const things: { day: string; item: Thing }[] = [];
  range.days.forEach((day) =>
    thingsOn(ctx, day).forEach((item) => {
      const key = item.kind + item.id;
      const over = item.at.minutes !== null && item.event ? new Date(item.event.end) <= now : day < today;
      const outside = range.part && (item.at.minutes === null || atTime(day, item.at.minutes) < range.from || atTime(day, item.at.minutes) >= range.to);
      if (seen[key] || over || outside || (only && item.kind !== only)) return;
      seen[key] = true;
      things.push({ day, item });
    })
  );
  const many = range.days.length > 1;
  const lines = listed(things.map(({ day, item }) => (many ? `${start(dayText(day, now))}: ${lineOf(item)}` : lineOf(item))));
  const late = range.days[0] === today && !range.part && only !== "event" ? todayOf(ctx).overdue.length : 0;
  const habits = range.days.length === 1 && range.days[0] === today && !range.part && !only && ctx.ready.habits ? habitsLeft(ctx).length : 0;
  const noun = only ?? "thing";
  return answer(
    things.length ? `${count(things.length, noun)} ${range.label}` : only ? `No ${only}s ${range.label}` : `Nothing planned ${range.label}`,
    lines.concat(late ? `${count(late, "overdue task")} too.` : [], habits ? `${count(habits, "habit")} left.` : [], gap ?? []),
    things.length === 1 ? refOf(things[0].item) : undefined
  );
}

function overdue(ctx: SmartContext): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  const late = todayOf(ctx).overdue;
  if (!late.length) return answer("Nothing is overdue");
  const lines = late.map((item) => `${item.title}, ${whenText(item.start !== null ? taskWhen(item.task) : { day: lateSince(item.task), minutes: null }, ctx.now)}`);
  return answer(`${count(late.length, "task")} overdue`, listed(lines), late.length === 1 ? itemRef(late[0]) : undefined);
}

function openCount(ctx: SmartContext, range: Range | null): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  if (range) return agenda(ctx, range, "task");
  const open = openTasks(ctx).filter((t) => !isSnoozed(t.task!, ctx.now));
  const today = open.filter((t) => t.at.day === dayKey(ctx.now)).length;
  const late = todayOf(ctx).overdue.length;
  const lines = listed(open.map((t) => [t.title, whenText(t.at, ctx.now)].filter(Boolean).join(", ")));
  return answer(count(open.length, "open task"), [`${today} for today${late ? `, ${late} overdue` : ""}.`, ...lines]);
}

// ── Habits, done things and time spent ───────────────────────────────

const habitsLeft = (ctx: SmartContext) => ctx.habits.filter((h) => h.frequency === "daily" && !habitDone(ctx, h, dayKey(ctx.now)));

function habits(ctx: SmartContext): AnswerPlan {
  const wait = missing(ctx, "habits", "habits");
  if (wait) return wait;
  const daily = ctx.habits.filter((h) => h.frequency === "daily");
  if (!daily.length) return answer("You have no daily habits yet");
  const left = habitsLeft(ctx);
  if (!left.length) return answer("All habits done today", [daily.map((h) => h.name).join(", ")]);
  return answer(`${count(left.length, "habit")} left today`, listed(left.map((h) => h.name)));
}

function doneThings(ctx: SmartContext, range: Range): AnswerPlan {
  const wait = missing(ctx, "tasks", "tasks");
  if (wait) return wait;
  const inRange = (iso: string) => new Date(iso) >= range.from && new Date(iso) < range.to;
  const tasks = ctx.tasks
    .filter((t) => t.status === "done" && t.completed_at && inRange(t.completed_at))
    .sort((a, b) => (a.completed_at! < b.completed_at! ? 1 : -1));
  const ticks = ctx.habitLogs.filter((l) => l.count > 0 && range.days.indexOf(l.logged_date.slice(0, 10)) !== -1).length;
  const minutes = ctx.sessions.reduce((sum, s) => (inRange(s.started_at) ? sum + s.minutes : sum), 0);
  const extra = [
    ctx.ready.habits && ticks > 0 && `${count(ticks, "habit check-in")}.`,
    ctx.ready.focus && minutes >= 1 && `${durationText(Math.round(minutes))} of focus time.`,
  ];
  if (!tasks.length) return answer(extra.some(Boolean) ? `No tasks finished ${range.label}` : `Nothing ticked off ${range.label}`, extra);
  return answer(`${count(tasks.length, "task")} done ${range.label}`, [...listed(tasks.map((t) => t.title)), ...extra]);
}

/** "How long did I study this week?", "how much time did I spend on maths?" */
function timeSpent(ctx: SmartContext, text: string, range: Range): AnswerPlan {
  const wait = missing(ctx, "focus", "focus time");
  if (wait) return wait;
  const topic = text.match(/\b(?:on|studying|doing|working on|for)\s+(?:the |my )?([a-z0-9][^?]*?)(?:\s+(?:today|yesterday|this|last|on|in)\b.*)?[?.!]*$/i)?.[1];
  const about = topic && !/^(?:focus|study|work|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\w*$/i.test(topic) ? topic : null;
  const sessions = ctx.sessions
    .filter((s) => new Date(s.started_at) >= range.from && new Date(s.started_at) < range.to)
    .map((s, i) => ({ ...s, kind: "task" as const, id: String(i) }));
  const counted = about ? findThings(about, sessions).map((m) => m.item) : sessions;
  const total = counted.reduce((sum, s) => sum + s.minutes, 0);
  const on = about ? ` on ${about}` : "";
  if (total < 1) return answer(`No focus time${on} ${range.label}`, ["Press Start on a task and I'll count it."]);

  const byTitle: Record<string, number> = {};
  counted.forEach((s) => (byTitle[s.title] = (byTitle[s.title] ?? 0) + s.minutes));
  const titles = Object.keys(byTitle).sort((a, b) => byTitle[b] - byTitle[a]);
  return answer(`${durationText(Math.round(total))}${on} ${range.label}`, titles.length > 1 ? listed(titles.map((t) => `${durationText(Math.round(byTitle[t]))}, ${t}`)) : []);
}

/** "Did I finish the maths sheet?", "did I do gym today?" */
function didI(ctx: SmartContext, name: string): AnswerPlan | null {
  const words = name.replace(/\b(?:today|yet|already|now)\b/gi, "").trim();
  const habit = pickThing(words, allHabits(ctx));
  if (habit.kind === "one" && ctx.ready.habits) {
    const done = habitDone(ctx, ctx.habits.filter((h) => h.id === habit.item.id)[0], dayKey(ctx.now));
    return answer(done ? `Yes, ${habit.item.title} is done today` : `Not yet, ${habit.item.title} is still open`);
  }
  if (!ctx.ready.tasks) return null;
  const all = ctx.tasks.map((task): Thing => ({ kind: "task", id: task.id, title: task.title, at: { day: null, minutes: null }, task }));
  const pick = pickThing(words, all);
  if (pick.kind !== "one") return null;
  const { task } = pick.item;
  if (task!.status !== "done") return answer(`Not yet, ${task!.title} is still open`, [task!.due_date && `Due ${dueText(task!.due_date, ctx.now)}.`], refOf(pick.item));
  return answer(`Yes, ${task!.title} is done`, [task!.completed_at && `You finished it ${dayText(dayKey(new Date(task!.completed_at)), ctx.now)}.`]);
}

// ── Finding one thing ────────────────────────────────────────────────

/** "When is the dentist?" */
function whenIs(ctx: SmartContext, name: string): AnswerPlan | null {
  if (!ctx.ready.tasks && !ctx.ready.events) return null;
  const found = findThings(name, nextEvents(ctx).concat(openTasks(ctx)));
  if (!found.length) return null;
  const best = found.filter((m) => m.cover === found[0].cover).slice(0, 3).map((m) => m.item);
  const when = (t: Thing) => start(whenText(t.at, ctx.now)) || "No date yet";
  if (best.length === 1) return answer(when(best[0]), [best[0].event?.location ? `${best[0].title}, ${best[0].event.location}` : best[0].title], refOf(best[0]));
  return answer(`I found ${best.length}`, best.map((t) => `${t.title}: ${when(t).toLowerCase()}`));
}

/** "What's my next class?" */
function nextEvent(ctx: SmartContext, kind: string): AnswerPlan | null {
  const today: Range = { days: [dayKey(ctx.now)] } as Range;
  const gap = calendarGap(ctx, today);
  if (gap) return answer("I can't see your calendar", [ctx.calendarConnected === false ? "Connect Google Calendar in Settings first." : "Try again in a moment."]);
  const upcoming = nextEvents(ctx).filter((t) => !t.event!.allDay && new Date(t.event!.start) > ctx.now);
  const wanted = /^events?$/.test(kind) ? upcoming : findThings(kind, upcoming).map((m) => m.item).sort((a, b) => (a.event!.start < b.event!.start ? -1 : 1));
  if (!wanted.length) return /^(?:events?|meetings?)$/.test(kind) ? answer(`No ${kind} coming up in the next days`) : null;
  return answer(wanted[0].title, [`${start(whenText(eventWhen(wanted[0].event!), ctx.now))}${wanted[0].event!.location ? `, ${wanted[0].event!.location}` : ""}`]);
}

const ASKING = " what whats when where which who how is are was were do does did i me my show tell find note notes about say said write wrote put have has get got there it ";

/** Looks through the notes for one with every word of the question. */
function fromNotes(ctx: SmartContext, text: string): AnswerPlan | null {
  if (!ctx.ready.notes) return null;
  const words = wordsOf(text).filter((w) => ASKING.indexOf(` ${w} `) === -1);
  if (!words.length || words.join("").length < 4) return null;
  const holds = (hay: string, word: string) => hay.toLowerCase().indexOf(word) !== -1;
  const found = ctx.notes
    .filter((n) => words.every((w) => holds(`${n.title}\n${n.body}`, w)))
    .sort((a, b) => words.filter((w) => holds(b.title, w)).length - words.filter((w) => holds(a.title, w)).length);
  if (!found.length) return null;
  const [note] = found;
  const lines = note.body.split("\n").map((l) => l.trim()).filter(Boolean);
  const best = lines.map((l) => ({ l, n: words.filter((w) => holds(l, w)).length })).sort((a, b) => b.n - a.n)[0];
  const text1 = best && best.n > 0 ? best.l : lines.slice(0, 3).join(" ");
  const cut = text1.length > 240 ? `${text1.slice(0, 240)}…` : text1;
  const others = found.length > 1 && `Also in: ${found.slice(1, 4).map((n) => n.title || n.body.slice(0, 40)).join(", ")}.`;
  return answer(note.title || (lines[0] ?? "").slice(0, 80), [cut !== note.title && cut, others]);
}

// ── Which question is it? ────────────────────────────────────────────

/** Is this asking something, even without a question mark? */
export function isQuestion(text: string): boolean {
  const t = text.trim().toLowerCase().replace(/[’]/g, "'");
  if (/\?\s*$/.test(t)) return true;
  return (
    /^(?:what|when|where|which|who|why|how)(?:'?s|'re)?\s+(?:should|do|does|did|is|are|am|was|were|have|has|had|can|could|will|would|now|next|fits?|much|many|long|time|left|else|task|tasks|habits?|event|events|class|classes|i (?:did|have|got|need|do)|on|due|happening|up|my|the)\b/.test(t) ||
    /^(?:what's|whats|when's|whens|where's|wheres|who's|how's)\b/.test(t) ||
    /^(?:am i|are there|is there|is my|do i|did i|have i|should i|can i|could i|will i|was i|any (?:plans?|events?|class|classes|meetings?|tasks?|deadlines?))\b/.test(t) ||
    /^(?:show|list)\s+(?:me\b|my\b|all my\b|today|tomorrow|overdue)/.test(t) ||
    /^(?:is|are)\s.+\s(?:done|finished|due|over)$/.test(t) ||
    /^anything (?:on|at|for|due|planned|left|today|tonight|tomorrow|this|next)\b/.test(t) ||
    /^tell me\b/.test(t) ||
    /^(?:i )?wonder(?:ing)? (?:if|what|when)\b/.test(t) ||
    /^(?:i'?m |am )?(?:free|busy|available)\s+(?:on|at|this|today|tonight|tomorrow|next|after|before|between|now|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/.test(t) ||
    /^(?:my |the |today's |tomorrow's )*(?:plan|plans|schedule|agenda|calendar|day|timetable)(?:\s+(?:for|on)?\s*(?:today|tomorrow|this week|next week|the week|(?:mon|tues|wednes|thurs|fri|satur|sun)day))?[.!]*$/.test(t) ||
    /^i(?:'ve| have)?(?: got| have)? .*\b(?:min|mins|minutes?|hours?)\b.*\bwhat\b/.test(t) ||
    /^(?:next|now what|overdue|what now|today|tomorrow|tonight|this week)[.!]*$/.test(t)
  );
}

/** The answer, or null when it takes more than looking at the lists. */
export function answerQuestion(text: string, ctx: SmartContext): AnswerPlan | null {
  const t = text.trim().toLowerCase().replace(/[’]/g, "'").replace(/[?!.\s]+$/, "");
  const { now } = ctx;
  const today = readRange("today", now)!;
  const range = readRange(t, now);
  const past = readRange(t, now, true);

  const spare = readAmount(t);
  const length = spare?.unit === "minute" ? spare.n : null;
  if (length && /\bwhen\b|^(?:do|is|have) .*\bfree\b/.test(t) && /\bfree\b/.test(t)) return roomFor(ctx, length, range);
  if (/\b(?:free|busy|available)\b/.test(t) && /\b(?:am i|are we|i'?m|if i|will i|when|free|busy)\b/.test(t) && !/\b(?:fits?|do in|do with)\b/.test(t)) {
    return !range && !/\bwhen\b/.test(t) ? freeNow(ctx) : freeTime(ctx, range ?? today);
  }

  if (/\b(?:how long|how much time|how many (?:hours|minutes)|time spent|focus time)\b/.test(t) && /\b(?:i|my|spent|focus|focused|stud(?:y|ied)|work(?:ed)?)\b/.test(t) && !/\b(?:until|till|left|will|should|does)\b/.test(t)) {
    return timeSpent(ctx, t, past ?? today);
  }
  if (/\bhabits?\b/.test(t) && !/\bhow\b.*\b(?:start|build|make)\b/.test(t)) return habits(ctx);
  if (/\b(?:overdue|late|behind|missed)\b/.test(t) && /\b(?:what|which|anything|how many|show|list|overdue|am i|did i)\b/.test(t)) return overdue(ctx);

  const did = t.match(/^(?:did i|have i|is|are)\s+(?:(?:already|just)\s+)?(?:(?:finish(?:ed)?|complete[d]?|done?|did)\s+)?(.+?)(?:\s+(?:done|finished))?$/);
  if (did && !/\b(?:anything|something|much|enough|tasks|everything|there)\b/.test(did[1])) {
    const known = didI(ctx, did[1]);
    if (known) return known;
  }
  if (/\b(?:did i|i did|have i|i've|i have|i)\b.*\b(?:do|did|done|finish|finished|complete|completed|get done|achieve[d]?|manage[d]?)\b|\b(?:what|how much|how many)\b.*\b(?:done|finished|completed)\b/.test(t) && !/\b(?:should|need|have to|can|left|do i)\b/.test(t)) {
    return doneThings(ctx, past ?? today);
  }

  if (/\b(?:fits?|free time|spare|gap|next (?:free )?hour)\b/.test(t) || (length && /\b(?:do|start|finish|have|got)\b/.test(t))) {
    return whatNow(ctx, length ?? (/\bnext (?:free )?hour\b/.test(t) ? 60 : null));
  }

  const following = t.match(/\b(?:my|the|what's|is) next (events?|meetings?|class|classes|exams?|lectures?|appointments?)\b/);
  if (following) return nextEvent(ctx, following[1]);
  if (/\bhow many\b.*\b(?:tasks?|things|to-?dos?)\b/.test(t)) return openCount(ctx, range);

  const when = t.match(/^(?:when(?:'s| is| are|s)?|what (?:time|day)(?:'s| is)?|which day is)\s+(?:my |the |our |is )*(.+?)(?:\s+(?:due|again|happening|scheduled|start|starts))?$/);
  if (when && !/\b(?:should|do|can|will|did)\b/.test(when[1])) return whenIs(ctx, when[1]) ?? fromNotes(ctx, t);

  const onlyDay = range && t.replace(/\b(?:today|tonight|tomorrow|tmrw|this|next|week|weekend|on|(?:mon|tues|wednes|thurs|fri|satur|sun)day)('s)?\b/g, "").trim() === "";
  const wantsDo = /\b(?:should i|do i do|to do|now|next|start with|first|do i start|work on)\b/.test(t);
  if (wantsDo && (!range || (range.days.length === 1 && range.days[0] === dayKey(now) && !range.part)) && t.split(" ").length <= 9 && !/\bnext (?:week|month|\w+day)\b/.test(t) && /^(?:what|whats|what's|now|next|tell me what|show me what|which|where)\b/.test(t)) {
    return whatNow(ctx, null);
  }
  if (range && (onlyDay || /\b(?:what's|whats|what is|what do i have|do i have|have i got|anything|any|plans?|schedule|agenda|calendar|timetable|my day|happening|show|list|due|deadlines?|events?|meetings?|class|classes|tasks?|should i do|do i need|need to do|to do|planned)\b/.test(t))) {
    const only = /\b(?:events?|meetings?|class|classes|calendar|timetable)\b/.test(t) ? "event" : /\b(?:due|deadlines?|tasks?|need to do|to-?dos?)\b/.test(t) ? "task" : undefined;
    return agenda(ctx, range, only);
  }
  if (/^(?:(?:(?:show|list|tell)(?: me)?(?: my| all my| the)?|what are my|my|what's on my|whats on my|what's my|whats my)\s+)?(?:open )?(?:plans?|schedule|agenda|day|calendar|timetable|tasks?|to-?dos?|list)$/.test(t)) {
    return /tasks?|do|list/.test(t.split(" ").pop()!) ? openCount(ctx, null) : agenda(ctx, today, /calendar|timetable/.test(t) ? "event" : undefined);
  }
  // "gym?"
  const about = t.split(" ").length <= 4 ? pickThing(t, nextEvents(ctx).concat(openTasks(ctx))) : null;
  if (about?.kind === "one" && about.whole) return whenIs(ctx, t);
  return fromNotes(ctx, t);
}
