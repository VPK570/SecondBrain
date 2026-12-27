"use client";

import { startFocus, stopFocus, type FocusSession } from "@/lib/focus";
import { setHabitCount } from "@/lib/habitActions";
import { runMutation } from "@/lib/mutate";
import type { PressStep } from "@/lib/native/presses";
import { edit } from "@/lib/offline/changes";
import { createClient } from "@/lib/supabase/client";
import { finishTask, snoozeTask, updateTask } from "@/lib/taskActions";

/** The usual functions save the time of saving. That is close enough for a press this fresh. */
const FRESH_MS = 60_000;
const isOld = (at: Date) => Date.now() - at.getTime() > FRESH_MS;

/** Sets the start or the end of a timer to when the button was pressed. */
async function setTimerTime(userId: string, id: string, patch: Partial<Pick<FocusSession, "started_at" | "ended_at">>) {
  const res = await runMutation<FocusSession[]>({
    key: `focus_sessions:${userId}`,
    optimistic: (list) => (list ?? []).map((row) => (row.id === id ? { ...row, ...patch } : row)),
    request: () => createClient().from("focus_sessions").update(patch).eq("id", id).select("id"),
    offline: [edit(userId, "focus_sessions", id, patch)],
    errorMsg: "Couldn't save the timer",
  });
  return res.ok;
}

/** Saves one step of a press, as if it was saved when it was pressed. False if it wasn't saved. */
export async function saveStep(userId: string, step: PressStep): Promise<FocusSession | boolean> {
  switch (step.do) {
    case "finish": {
      const done = await finishTask(userId, step.task);
      if (done && isOld(step.at)) await updateTask(userId, done, { completed_at: step.at.toISOString() });
      return done !== null;
    }
    case "snooze":
      return (await snoozeTask(userId, step.task, step.until.toISOString())) !== null;
    case "start": {
      const session = await startFocus(userId, step.task);
      if (session && isOld(step.at) && new Date(session.started_at) > step.at) {
        await setTimerTime(userId, session.id, { started_at: step.at.toISOString() });
      }
      return session ?? false;
    }
    case "stop":
      if (step.session.ended_at === null && !isOld(step.at)) return stopFocus(userId, step.session);
      return setTimerTime(userId, step.session.id, { ended_at: step.at.toISOString() });
    case "habit":
      return setHabitCount(userId, step.habit, step.day, Math.max(1, step.habit.target_count), step.existing);
  }
}
