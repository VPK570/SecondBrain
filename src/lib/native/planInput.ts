import { focusEnd, runningFocus } from "@/lib/focus";
import { dedupeEvents, type CalendarEvent } from "@/lib/schedule";
import type { PlanInput } from "./plan";
import { withPresses, type PressLists } from "./presses";
import { toPlanSettings, type ReminderSettings } from "./reminderSettings";
import type { PhoneAction } from "./types";

/** What syncPhone() needs, with the presses that aren't saved yet already counted. Pure. */
export function planInput(
  lists: PressLists,
  events: CalendarEvent[],
  presses: PhoneAction[],
  settings: ReminderSettings,
  now: Date
): PlanInput {
  const { tasks, habits, logs, sessions } = withPresses(lists, presses, now);
  const running = runningFocus(sessions.rows);
  // A timer nobody stopped would count up on the phone for days.
  const timer = running && !focusEnd(running.started_at, now).forgotten ? running : null;
  const ownEvents = tasks.rows.reduce<string[]>(
    (ids, task) => (task.google_calendar_event_id ? ids.concat(task.google_calendar_event_id) : ids),
    []
  );
  return {
    now,
    tasks: tasks.rows,
    events: dedupeEvents(events, ownEvents),
    habits: habits.rows,
    habitLogs: logs.rows,
    settings: toPlanSettings(settings),
    timer: timer && {
      ...(timer.task_id ? { taskId: timer.task_id } : {}),
      title: timer.title,
      startedAt: new Date(timer.started_at).getTime(),
    },
  };
}
