// What /api/ai/assist sends to the model, and what it accepts back. Pure: no SDK
// and no secrets. The model only ever sees short stand-in ids ("t1"), and a plan
// can only point at things that were in the list this server made for it.
import { dayKey, dueDayKey } from "@/lib/dates";
import type { CalendarItem } from "@/lib/calendarEvent";
import type { Task } from "@/lib/queries";
import { isAllDayValue, parseRule } from "@/lib/recurrence";
import { isQuestion } from "@/lib/smart/answer";
import { wordsOf } from "@/lib/smart/match";
import type { Change, Edit, NewThing, SmartPlan, ThingKind, ThingRef } from "@/lib/smart/types";
import {
  asConfidence,
  asObject,
  asPriority,
  asText,
  AUTO_ACCEPT_CONFIDENCE,
  isRealDate,
  localNowString,
  MAX_ITEMS,
  normalizeItem,
  toDueDate,
  validateRequest,
  type ValidationError,
} from "./schema";

/** Longer texts are kept as notes on the device. */
export const MAX_ASSIST_CHARS = 2_000;

export interface AssistRequest {
  text: string;
  tzOffsetMinutes: number;
  localNow?: string;
}

export function validateAssist(body: unknown): ValidationError | AssistRequest {
  const { text, tzOffsetMinutes, localNow } = asObject(body);
  if (typeof text !== "string" || !text.trim()) return { error: "Provide text", status: 400 };
  if (text.trim().length > MAX_ASSIST_CHARS) return { error: `Text is over ${MAX_ASSIST_CHARS} characters`, status: 413 };
  const read = validateRequest({ text, tzOffsetMinutes, localNow });
  return "error" in read ? read : { text: read.text!, tzOffsetMinutes: read.tzOffsetMinutes, localNow: read.localNow };
}

// ── What the model gets to see ───────────────────────────────────────

const MAX_THINGS = 80;
/** Together with the instructions and the request, this is all that is sent. */
const MAX_CONTEXT_CHARS = 12_000;
const MAX_TITLE = 120;
const MAX_PROJECTS = 40;

export interface AssistRows {
  tasks: Pick<Task, "id" | "title" | "due_date" | "scheduled_for" | "priority" | "project_id" | "estimated_minutes">[];
  habits: { id: string; name: string }[];
  notes: { id: string; title: string }[];
  events: CalendarItem[];
  projects: { id: string; title: string }[];
}

export interface AssistContext {
  lines: string[];
  projectLines: string[];
  /** How many things didn't fit. */
  left: number;
  canEvent: boolean;
  /** Stand-in id to the real thing. */
  refs: Record<string, ThingRef & { locked?: boolean }>;
  projectIds: Record<string, string>;
}

interface Candidate {
  ref: ThingRef & { locked?: boolean };
  /** Days from today, for things that have a date. */
  away: number;
  facts: Record<string, unknown>;
}

const NO_DATE_AWAY = 30;

/** Picks what may matter for `text`: things it names first, then what is nearest in time. */
export function buildContext(
  text: string,
  rows: AssistRows,
  { now, tzOffsetMinutes, canEvent }: { now: Date; tzOffsetMinutes: number; canEvent: boolean }
): AssistContext {
  const local = (value: string) => (isAllDayValue(value) ? dueDayKey(value) : localNowString(new Date(value), tzOffsetMinutes));
  const today = localNowString(now, tzOffsetMinutes).slice(0, 10);
  const daysAway = (day: string | null | undefined) =>
    day ? Math.abs(Math.round((Date.parse(day.slice(0, 10)) - Date.parse(today)) / 86_400_000)) : NO_DATE_AWAY;
  const said = wordsOf(text);
  const hits = (title: string) => wordsOf(title).filter((word) => said.indexOf(word) !== -1).length;

  const projects = rows.projects.slice(0, MAX_PROJECTS);
  const projectIds: Record<string, string> = {};
  const projectAlias: Record<string, string> = {};
  projects.forEach(({ id }, i) => {
    projectIds[`p${i + 1}`] = id;
    projectAlias[id] = `p${i + 1}`;
  });

  const tasks = rows.tasks.map((task): Candidate => {
    const due = task.due_date ? local(task.due_date) : undefined;
    const planned = task.scheduled_for?.slice(0, 10);
    return {
      ref: { kind: "task", id: task.id, title: task.title },
      away: Math.min(daysAway(due), daysAway(planned)),
      facts: {
        due,
        planned_day: planned,
        minutes: task.estimated_minutes ?? undefined,
        priority: task.priority ?? undefined,
        project: (task.project_id && projectAlias[task.project_id]) || undefined,
      },
    };
  });
  const events = rows.events.map((event): Candidate => {
    const start = event.allDay ? event.start.slice(0, 10) : local(event.start);
    return {
      ref: { kind: "event", id: event.id, title: event.title, ...(event.lock ? { locked: true } : {}) },
      away: daysAway(start),
      facts: { start, end: event.allDay ? event.end.slice(0, 10) : local(event.end), can_change: event.lock ? false : undefined },
    };
  });
  const habits = rows.habits.map((habit): Candidate => ({ ref: { kind: "habit", id: habit.id, title: habit.name }, away: 0, facts: {} }));
  // Notes are private and seldom matter here, so only the ones the text names.
  const notes = rows.notes
    .filter((note) => hits(note.title) > 0)
    .map((note): Candidate => ({ ref: { kind: "note", id: note.id, title: note.title }, away: 0, facts: {} }));

  const ranked = tasks
    .concat(events, habits, notes)
    .map((candidate, i) => ({ candidate, i, score: hits(candidate.ref.title) * 1000 - candidate.away }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ candidate }) => candidate);

  const context: AssistContext = {
    lines: [],
    projectLines: projects.map(({ id, title }) => JSON.stringify({ id: projectAlias[id], title: title.slice(0, MAX_TITLE) })),
    left: 0,
    canEvent,
    refs: {},
    projectIds,
  };
  let size = context.projectLines.join("\n").length;
  ranked.forEach(({ ref, facts }) => {
    const id = `${ref.kind.charAt(0)}${context.lines.length + 1}`;
    // JSON keeps a title on its own line, whatever it contains.
    const line = JSON.stringify({ id, kind: ref.kind, title: ref.title.slice(0, MAX_TITLE), ...facts });
    if (context.lines.length >= MAX_THINGS || size + line.length > MAX_CONTEXT_CHARS) {
      context.left += 1;
      return;
    }
    size += line.length + 1;
    context.lines.push(line);
    context.refs[id] = ref;
  });
  return context;
}

// ── What the model may say ───────────────────────────────────────────

const text = { type: "string" };
const maybeText = { type: ["string", "null"] };
const confidence = { type: "number", minimum: 0, maximum: 1 };
const priority = { type: ["string", "null"], enum: ["low", "medium", "high", null] };

export const ASSIST_JSON_SCHEMA = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["save", "change", "answer", "unclear"] },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["task", "note", "idea", "event"] },
          title: text,
          details: text,
          due_local: maybeText,
          end_local: maybeText,
          repeat: maybeText,
          minutes: { type: ["integer", "null"] },
          priority,
          project_id: maybeText,
          confidence,
        },
        required: ["type", "title", "details", "due_local", "end_local", "repeat", "minutes", "priority", "project_id", "confidence"],
      },
    },
    changes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: text,
          action: { type: "string", enum: ["finish", "move", "snooze", "edit", "delete"] },
          day: maybeText,
          time: maybeText,
          new_title: maybeText,
          priority,
          project_id: maybeText,
          confidence,
        },
        required: ["id", "action", "day", "time", "new_title", "priority", "project_id", "confidence"],
      },
    },
    answer: text,
    lines: { type: "array", items: text },
    about: maybeText,
  },
  required: ["kind", "items", "changes", "answer", "lines", "about"],
} as const;

// ── Reading it ───────────────────────────────────────────────────────

const ALLOWED: Record<ThingKind, string> = {
  task: "finish move snooze edit delete",
  event: "move edit delete",
  habit: "finish",
  note: "edit delete",
};

const MAX_MINUTES = 24 * 60;
const HOUR = 3_600_000;

interface ReadOptions {
  request: AssistRequest;
  context: AssistContext;
}

const has = (map: object, key: string) => Object.prototype.hasOwnProperty.call(map, key);
const list = (raw: unknown) => (Array.isArray(raw) ? raw.slice(0, MAX_ITEMS) : []);

function readThing(raw: unknown, { request, context }: ReadOptions): NewThing | null {
  const r = asObject(raw);
  const tz = request.tzOffsetMinutes;
  const project = typeof r.project_id === "string" && has(context.projectIds, r.project_id) ? context.projectIds[r.project_id] : null;
  const item = normalizeItem({ ...r, project_id: project }, { projectIds: project ? [project] : [], tzOffsetMinutes: tz });
  if (!item) return null;

  const end = toDueDate(r.end_local, tz);
  if (r.type === "event" && context.canEvent && item.due_date) {
    const start = item.due_date;
    const allDay = isAllDayValue(start);
    const fits = end !== null && isAllDayValue(end) === allDay && Date.parse(end) > Date.parse(start);
    const usual = new Date(Date.parse(start) + (allDay ? 24 * HOUR : HOUR)).toISOString();
    return { ...item, type: "event", priority: null, project_id: null, end: fits ? end : allDay ? usual.slice(0, 10) : usual };
  }

  const thing: NewThing = item;
  if (thing.type !== "task") return thing;
  // Without a first day there is nothing to repeat from.
  if (typeof r.repeat === "string" && parseRule(r.repeat) && item.due_date) thing.recurrence_rule = r.repeat;
  if (typeof r.minutes === "number" && r.minutes >= 1 && r.minutes <= MAX_MINUTES) thing.estimated_minutes = Math.round(r.minutes);
  return thing;
}

function readOneChange(raw: unknown, { request, context }: ReadOptions): { change: Change; sure: boolean } | null {
  const r = asObject(raw);
  if (typeof r.id !== "string" || !has(context.refs, r.id)) return null;
  const { locked, ...item } = context.refs[r.id];
  if (locked || typeof r.action !== "string" || ALLOWED[item.kind].split(" ").indexOf(r.action) === -1) return null;

  const day = typeof r.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && isRealDate(r.day) ? r.day : null;
  const time = typeof r.time === "string" ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(r.time) : null;
  const minutes = time ? Number(time[1]) * 60 + Number(time[2]) : null;
  // Doing something to a thing the person never named is worth a question first.
  const said = wordsOf(request.text);
  const named = wordsOf(item.title).some((word) => said.indexOf(word) !== -1);
  const sure = named && asConfidence(r.confidence) >= AUTO_ACCEPT_CONFIDENCE;

  switch (r.action) {
    case "finish":
    case "delete":
      return { change: { action: r.action, item }, sure };
    case "move":
      return day || minutes !== null ? { change: { action: "move", item, to: { day, minutes } }, sure } : null;
    case "snooze": {
      const until = day && toDueDate(`${day}T${time ? time[0] : "00:00"}`, request.tzOffsetMinutes);
      return until ? { change: { action: "snooze", item, until }, sure } : null;
    }
    default: {
      const edit: Edit = {};
      const title = asText(r.new_title, 200);
      const wanted = asPriority(r.priority);
      if (title) edit.title = title;
      if (item.kind === "task" && wanted) edit.priority = wanted;
      if (item.kind === "task" && typeof r.project_id === "string" && has(context.projectIds, r.project_id)) {
        edit.project_id = context.projectIds[r.project_id];
      }
      return Object.keys(edit).length ? { change: { action: "edit", item, edit }, sure } : null;
    }
  }
}

const unclear = (title: string): SmartPlan => ({ kind: "unclear", title, lines: [], options: [], askAi: false });

/** Turns what the model said into a plan. Whatever isn't allowed or isn't real is left out. */
export function normalizeAssist(raw: unknown, options: ReadOptions): SmartPlan {
  const r = asObject(raw);
  const { request, context } = options;
  const said = asText(r.answer, 300);

  if (r.kind === "answer" && said) {
    const lines = list(r.lines).map((line) => asText(line, 200)).filter(Boolean).slice(0, 8);
    const about = typeof r.about === "string" && has(context.refs, r.about) ? context.refs[r.about] : null;
    return { kind: "answer", title: said, lines, ...(about?.kind === "task" ? { open: about } : {}) };
  }

  const things = list(r.items)
    .map((item) => readThing(item, options))
    .filter((item): item is NewThing => item !== null);

  if (r.kind === "change") {
    const seen: Record<string, true> = {};
    const read = list(r.changes)
      .map((change) => readOneChange(change, options))
      .filter((one): one is { change: Change; sure: boolean } => {
        const key = one && `${one.change.action}:${one.change.item.kind}:${one.change.item.id}`;
        if (!key || seen[key]) return false;
        return (seen[key] = true);
      });
    if (read.length) {
      const plan: SmartPlan = { kind: "change", changes: read.map(({ change }) => change) };
      if (things.length) plan.things = things;
      // A question never changes anything without a yes.
      if (isQuestion(request.text) || read.some(({ sure }) => !sure)) plan.unsure = true;
      return plan;
    }
    if (!things.length) return unclear("I couldn't find what to change");
  }

  if ((r.kind === "save" || r.kind === "change") && things.length) return { kind: "save", things };
  return unclear((r.kind === "unclear" && said) || "I'm not sure what you mean");
}

/** The days of events to load for the model. */
export const ASSIST_EVENT_DAYS = 14;
export const isOver = (event: CalendarItem, now: Date) =>
  event.allDay ? event.end.slice(0, 10) < dayKey(now) : Date.parse(event.end) <= now.getTime();
