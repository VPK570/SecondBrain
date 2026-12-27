"use client";

// Carries out a plan with the same helpers the screens use, and says what
// happened. Every id is looked up again in the rows on this device, so a plan
// from the server can only touch things the user really has.
import { detailsToContent, noteFields, routeItem } from "@/lib/ai/apply";
import type { AiItem } from "@/lib/ai/schema";
import { createEvent, deleteEvent, updateEvent } from "@/lib/calendarClient";
import { dayKey } from "@/lib/dates";
import { moveTasks, tickHabit } from "@/lib/dayActions";
import { createNote, deleteNote, updateNote, type Note } from "@/lib/notes";
import { shorten } from "@/lib/noteText";
import { isOnlyHere } from "@/lib/offline/outbox";
import { capture, type Captured } from "@/lib/offline/send";
import type { QueuedTaskFields } from "@/lib/offline/queue";
import type { Task } from "@/lib/queries";
import { patchBack, taskFields } from "@/lib/reviewActions";
import { createTask, deleteTask, finishTask, moveTask, snoozeTask, updateTask, type TaskPatch } from "@/lib/taskActions";
import { deleteTasks, finishTasks } from "@/lib/taskBulk";
import { doneText, thingText } from "./describe";
import { quietly, type Quiet } from "./quietly";
import { moveEventTo, moveTaskTo } from "./things";
import type { Change, ChangePlan, NewThing, SavePlan, SmartContext, ThingKind } from "./types";

/** The lists a plan is carried out on. */
export type SmartRows = Omit<SmartContext, "notes"> & { notes: Note[] };

export interface Outcome {
  /** Nothing went wrong. */
  ok: boolean;
  /** Something was saved or changed. */
  any: boolean;
  title: string;
  lines: string[];
  who: ThingKind;
  undo?: () => void;
  task?: Task;
}

type Step = { ok: boolean; undo?: () => void; note?: string; task?: Task };

const both = (steps: Step[]) => {
  const undos = steps.map(({ undo }) => undo).filter((undo): undo is () => void => Boolean(undo));
  return undos.length ? () => undos.reverse().forEach((undo) => undo()) : undefined;
};

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const ON_DEVICE = "Kept on this device. It syncs when you're back online.";

// ── Saving ───────────────────────────────────────────────────────────

const fromCapture = ({ result, undo, task }: Captured, note?: string): Step => ({
  ok: result !== "failed",
  task,
  note: result === "queued" ? ON_DEVICE : result === "sent" ? note : undefined,
  undo: result === "failed" ? undefined : () => void undo(),
});

/** Puts the words in the Inbox as they are, for when nothing better works. */
export async function keepWords(userId: string, text: string, source: "typed" | "voice" = "typed"): Promise<Step> {
  return fromCapture(await capture({ kind: "inbox", userId, body: text, suggestedType: "note", source }));
}

async function saveNote(userId: string, thing: NewThing): Promise<Step> {
  const fields = noteFields(thing);
  const { value: note } = await quietly(() => createNote(userId, fields), { errors: true });
  if (note) {
    const waits = isOnlyHere("notes", note.id);
    return { ok: true, note: waits ? ON_DEVICE : undefined, undo: () => void deleteNote(userId, note) };
  }
  const kept = await keepWords(userId, [fields.title, fields.body].filter(Boolean).join("\n"));
  return { ...kept, note: kept.note ?? "Notes couldn't be reached, so it's in your Inbox." };
}

async function saveTask(userId: string, thing: NewThing, note?: string): Promise<Step> {
  const unsure = routeItem(thing as AiItem) === "unsure";
  const fields: QueuedTaskFields = { title: thing.title, due_date: thing.due_date, project_id: thing.project_id };
  if (thing.priority) fields.priority = thing.priority;
  if (thing.recurrence_rule) fields.recurrence_rule = thing.recurrence_rule;
  if (thing.estimated_minutes) fields.estimated_minutes = thing.estimated_minutes;
  if (thing.details) fields.content = detailsToContent(thing.details) as unknown as string;
  if (unsure) fields.is_unsure = true;
  return fromCapture(await capture({ kind: "task", userId, fields }), note ?? (unsure ? "I'm not sure about this one, so it's waiting in Review." : undefined));
}

async function saveEvent(userId: string, thing: NewThing): Promise<Step> {
  const start = thing.due_date!;
  const allDay = start.indexOf("T") === -1;
  const { value: event } = await quietly(() => createEvent({ title: thing.title, start, end: thing.end ?? start, allDay }), { errors: true });
  if (event) return { ok: true, undo: () => void quietly(() => deleteEvent(event)) };
  return saveTask(userId, { ...thing, type: "task" }, "Your calendar couldn't be reached, so it's a task.");
}

const saveThing = (userId: string, thing: NewThing) =>
  thing.type === "event" && thing.due_date ? saveEvent(userId, thing) : thing.type === "note" || thing.type === "idea" ? saveNote(userId, thing) : saveTask(userId, thing);

const whoIs = (thing: NewThing): ThingKind => (thing.type === "idea" ? "note" : thing.type);

export async function runSave(userId: string, plan: SavePlan, rows: Pick<SmartRows, "now" | "projects">): Promise<Outcome> {
  const steps: Step[] = [];
  for (const thing of plan.things) steps.push(await saveThing(userId, thing));
  const saved = plan.things.filter((_, i) => steps[i].ok);
  const lost = plan.things.filter((_, i) => !steps[i].ok).map((thing) => `${thing.title} wasn't saved.`);
  const notes = steps.map(({ note }) => note).filter((note, i, all): note is string => Boolean(note) && all.indexOf(note) === i);
  const [first] = plan.things;
  const one = plan.things.length === 1;
  return {
    ok: !lost.length,
    any: saved.length > 0,
    title: !saved.length ? "That wasn't saved" : one ? first.title || shorten(first.details, 80) : `${saved.length} ${saved.length === 1 ? "thing" : "things"} saved`,
    lines: one ? (saved.length ? [thingText(first, rows), ...notes] : []) : saved.map((thing) => `${thing.title}: ${thingText(thing, rows)}`).concat(notes, lost),
    who: whoIs(first),
    undo: both(steps),
    task: one ? steps[0].task : undefined,
  };
}

// ── Changing ─────────────────────────────────────────────────────────

const step = ({ value, undo }: Quiet<unknown>): Step => ({ ok: Boolean(value), undo });

/** The same kind of change to several tasks is one write, so it works or fails as a whole. */
async function changeTasks(userId: string, changes: Change[], rows: SmartRows): Promise<Step[]> {
  const found = changes
    .map((change) => ({ change, task: rows.tasks.find(({ id }) => id === change.item.id) }))
    .filter((one): one is { change: Change; task: Task } => Boolean(one.task));
  const steps: Step[] = changes.length > found.length ? [{ ok: false }] : [];
  const of = (action: Change["action"]) => found.filter(({ change }) => change.action === action);

  const finish = of("finish").map(({ task }) => task);
  if (finish.length === 1) steps.push(step(await quietly(() => finishTask(userId, finish[0]))));
  else if (finish.length) steps.push(step(await quietly(() => finishTasks(userId, finish))));

  const moves = of("move").map(({ change, task }) => ({ task, patch: change.action === "move" ? moveTaskTo(task, change.to, rows.now) : {} }));
  if (moves.length === 1) steps.push(step(await quietly(() => moveTask(userId, moves[0].task, moves[0].patch, "Moved"))));
  else if (moves.length) steps.push(step(await quietly(() => moveTasks(userId, moves, "Moved"))));

  const gone = of("delete").map(({ task }) => task);
  if (gone.length) {
    const { value } = await quietly(() => (gone.length === 1 ? deleteTask(userId, gone[0]) : deleteTasks(userId, gone)));
    steps.push({ ok: value, undo: value ? () => gone.forEach((task) => void createTask(userId, taskFields(task))) : undefined });
  }

  for (const { change, task } of found) {
    if (change.action === "snooze") steps.push(step(await quietly(() => snoozeTask(userId, task, change.until))));
    if (change.action !== "edit") continue;
    const patch: TaskPatch = change.edit;
    const saved = await updateTask(userId, task, patch);
    steps.push({ ok: Boolean(saved), undo: saved ? () => void updateTask(userId, saved, patchBack(task, patch)) : undefined });
  }
  return steps;
}

async function changeOther(userId: string, change: Change, rows: SmartRows): Promise<Step> {
  const { kind, id } = change.item;
  if (kind === "event") {
    const event = rows.events.find((one) => one.id === id);
    if (!event || event.lock) return { ok: false, note: event && "Only the person who made that event can change it." };
    if (change.action === "move") return step(await quietly(() => updateEvent(event, moveEventTo(event, change.to, rows.now))));
    if (change.action === "edit" && change.edit.title) return step(await quietly(() => updateEvent(event, { title: change.edit.title })));
    if (change.action !== "delete") return { ok: false };
    const { value } = await quietly(() => deleteEvent(event));
    // An event made again would lose its guests, so that one can't be taken back.
    const { title, start, end, allDay, calendarId } = event;
    const back = value && !event.guests ? () => void quietly(() => createEvent({ title, start, end, allDay, calendarId })) : undefined;
    return { ok: value, undo: back };
  }
  if (kind === "habit") {
    const habit = rows.habits.find((one) => one.id === id);
    if (!habit || change.action !== "finish") return { ok: false };
    const today = dayKey(rows.now);
    const log = rows.habitLogs.find((one) => one.habit_id === id && one.logged_date === today);
    // Ticking it again would take the tick away.
    if (log && log.count >= (habit.frequency === "daily" ? habit.target_count : 1)) return { ok: true, note: "It was already done today." };
    return step(await quietly(() => tickHabit(userId, habit, today, log)));
  }
  const note = rows.notes.find((one) => one.id === id);
  if (!note) return { ok: false };
  if (change.action === "delete") {
    const ok = await deleteNote(userId, note);
    return { ok, undo: ok ? () => void createNote(userId, note) : undefined };
  }
  const title = change.action === "edit" && change.edit.title;
  if (!title) return { ok: false };
  const saved = await updateNote(userId, note, { title });
  return { ok: Boolean(saved), undo: saved ? () => void updateNote(userId, saved, { title: note.title }) : undefined };
}

/** Call it for a plan that `mustAsk` only after the user said yes. */
export async function runChange(userId: string, plan: ChangePlan, rows: SmartRows): Promise<Outcome> {
  const tasks = plan.changes.filter(({ item }) => item.kind === "task");
  const steps = tasks.length ? await changeTasks(userId, tasks, rows) : [];
  for (const change of plan.changes) if (change.item.kind !== "task") steps.push(await changeOther(userId, change, rows));
  const failed = steps.some(({ ok }) => !ok);
  const worked = steps.some(({ ok }) => ok);

  const added = plan.things?.length ? await runSave(userId, { kind: "save", things: plan.things }, rows) : null;
  const [first] = plan.changes;
  const one = plan.changes.length === 1;
  const notes = steps.map(({ note }) => note).filter((note): note is string => Boolean(note));
  const after = one && first.item.kind === "task" && worked ? rows.tasks.find(({ id }) => id === first.item.id) : undefined;
  return {
    ok: !failed && added?.ok !== false,
    any: worked || Boolean(added?.any),
    title: !worked ? "That didn't work" : one ? first.item.title : failed ? "Not all of it worked" : `${plan.changes.length} changes made`,
    lines: (worked && !failed ? plan.changes.map((change) => (one ? doneText(change, rows.now) : `${change.item.title}: ${lower(doneText(change, rows.now))}`)) : []).concat(
      notes,
      added ? [added.any ? `Also saved ${added.title}.` : added.title] : []
    ),
    who: first.item.kind,
    undo: both(steps.concat(added ? [{ ok: added.ok, undo: added.undo }] : [])),
    task: first.action === "delete" ? undefined : after,
  };
}
