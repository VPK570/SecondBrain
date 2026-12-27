// What a button pressed in a notification should change. Pure: src/components/phone/
// loads the lists, saves the steps and keeps the presses that are still waiting.

import { dayKey } from "@/lib/dates";
import { focusEnd, type FocusSession } from "@/lib/focus";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";
import type { RowsState } from "@/lib/rows";
import type { PhoneAction } from "./types";

export type PressList<T> = Pick<RowsState<T>, "rows" | "status" | "error">;

export interface PressLists {
  tasks: PressList<Task>;
  habits: PressList<Habit>;
  logs: PressList<HabitLog>;
  sessions: PressList<FocusSession>;
}

export type PressStep =
  | { do: "finish"; task: Task; at: Date }
  | { do: "snooze"; task: Task; until: Date }
  | { do: "start"; task: Task; at: Date }
  | { do: "stop"; session: FocusSession; at: Date }
  | { do: "habit"; habit: Habit; day: string; existing?: HabitLog };

/** How long the Snooze button in a notification waits. The same number is in Reminders.java. */
export const SNOOZE_MINUTES = 10;

/** "never" means the table doesn't exist yet, so waiting for it would hold up everything else. */
function readiness(list: PressList<unknown>): "ready" | "wait" | "never" {
  if (list.status === "ready") return "ready";
  return list.status === "error" && list.error?.kind === "needs-migration" ? "never" : "wait";
}

const time = (iso: string) => new Date(iso).getTime();

/**
 * What to save for one press, in order. An empty list means there is nothing
 * (left) to do, and "wait" that the lists it needs haven't loaded.
 */
export function stepsFor(press: PhoneAction, have: PressLists, now: Date): PressStep[] | "wait" {
  if (press.kind === "habit") return press.action === "done" ? habitSteps(press, have) : [];
  // Events only have "Got it" and Snooze, and the phone does both by itself.
  if (press.kind !== "task") return [];

  const tasks = readiness(have.tasks);
  if (tasks !== "ready") return tasks === "wait" ? "wait" : [];
  const task = have.tasks.rows.find((t) => t.id === press.id);
  const open = task && task.status !== "done" ? task : null;
  const at = new Date(press.at);

  if (press.action === "snooze") {
    const until = new Date(press.at + SNOOZE_MINUTES * 60_000);
    // A snooze that is already over has rung again by itself.
    return open && until > now ? [{ do: "snooze", task: open, until }] : [];
  }

  const timers = readiness(have.sessions);
  // Finishing a task shouldn't wait for timers that can't be loaded.
  if (timers === "wait" && (press.action !== "done" || have.sessions.status === "loading")) return "wait";
  const sessions = timers === "ready" ? have.sessions.rows : [];
  const running = sessions.find((s) => s.ended_at === null);
  const own = running?.task_id === press.id ? running : undefined;

  switch (press.action) {
    case "done": {
      if (!open) return [];
      const finish: PressStep = { do: "finish", task: open, at };
      return own ? [stop(own, at), finish] : [finish];
    }
    case "start": {
      const going = own && !focusEnd(own.started_at, at).forgotten;
      // If something was started after this press, here or on another device, that one counts.
      if (!open || going || timers === "never" || sessions.some((s) => time(s.started_at) >= press.at)) return [];
      const start: PressStep = { do: "start", task: open, at };
      return running ? [stop(running, at), start] : [start];
    }
    case "stop": {
      if (own) return [stop(own, at)];
      // Another screen may have ended a timer that looked forgotten. The press says when it really ended.
      const ended = sessions.find(
        (s) => s.task_id === press.id && s.ended_at !== null && time(s.started_at) <= press.at && time(s.ended_at) > press.at
      );
      return ended ? [stop(ended, at)] : [];
    }
    default:
      return [];
  }
}

/** Never before it started, and a forgotten timer counts up to the limit. */
function stop(session: FocusSession, at: Date): PressStep {
  return { do: "stop", session, at: new Date(focusEnd(session.started_at, at).endedAt) };
}

function habitSteps(press: PhoneAction, have: PressLists): PressStep[] | "wait" {
  const states = [readiness(have.habits), readiness(have.logs)];
  if (states.indexOf("never") >= 0) return [];
  if (states.indexOf("wait") >= 0) return "wait";
  const habit = have.habits.rows.find((h) => h.id === press.id);
  if (!habit) return [];
  const day = dayKey(new Date(press.at));
  const existing = have.logs.rows.find((l) => l.habit_id === habit.id && l.logged_date === day);
  if ((existing?.count ?? 0) >= Math.max(1, habit.target_count)) return [];
  return [{ do: "habit", habit, day, existing }];
}

const change = <T extends { id: string }>(list: PressList<T>, id: string, patch: Partial<T>): PressList<T> => ({
  ...list,
  rows: list.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
});

/** The lists as they are after a step. `saved` is the timer the database made for a "start". */
export function afterStep(have: PressLists, step: PressStep, saved?: FocusSession): PressLists {
  switch (step.do) {
    case "finish":
      return { ...have, tasks: change(have.tasks, step.task.id, { status: "done", completed_at: step.at.toISOString() }) };
    case "snooze":
      return { ...have, tasks: change(have.tasks, step.task.id, { snoozed_until: step.until.toISOString() }) };
    case "stop":
      return { ...have, sessions: change(have.sessions, step.session.id, { ended_at: step.at.toISOString() }) };
    case "start": {
      const session: FocusSession = {
        id: saved?.id ?? `press:${step.task.id}`,
        task_id: step.task.id,
        title: step.task.title,
        started_at: step.at.toISOString(),
        ended_at: null,
      };
      return { ...have, sessions: { ...have.sessions, rows: [session].concat(have.sessions.rows) } };
    }
    case "habit": {
      const { habit, day, existing } = step;
      const log: HabitLog = {
        id: existing?.id ?? `press:${habit.id}:${day}`,
        habit_id: habit.id,
        user_id: existing?.user_id ?? "",
        logged_date: day,
        count: Math.max(1, habit.target_count),
        notes: existing?.notes ?? null,
      };
      return { ...have, logs: { ...have.logs, rows: have.logs.rows.filter((l) => l !== existing).concat(log) } };
    }
  }
}

/**
 * The lists as they will be once these presses are saved. The phone's plan is
 * made from these, so a task you finished offline doesn't ring again.
 */
export function withPresses(have: PressLists, presses: PhoneAction[], now: Date): PressLists {
  return presses.reduce((lists, press) => {
    const steps = stepsFor(press, lists, now);
    return steps === "wait" ? lists : steps.reduce((l, step) => afterStep(l, step), lists);
  }, have);
}
