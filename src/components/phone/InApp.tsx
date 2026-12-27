"use client";

import { useMemo } from "react";
import { useCalendarEvents } from "@/lib/calendarClient";
import { dayKey } from "@/lib/dates";
import { useFocusSessions } from "@/lib/focus";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import type { PressLists } from "@/lib/native/presses";
import { useTasks } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { useNow } from "@/lib/useNow";
import { useLaunches } from "./useLaunches";
import { usePhonePlan } from "./usePhonePlan";
import { usePhoneSeen } from "./usePhoneSeen";
import { usePresses } from "./usePresses";
import { useStopWebPush } from "./useStopWebPush";

/** The working part of <PhoneSync>. Only rendered in the Android app, for a signed-in user. */
export function InApp() {
  const { id: userId } = useUser();
  const day = dayKey(useNow());
  const tasks = useTasks(userId);
  const habits = useHabits(userId);
  const logs = useHabitLogs(userId);
  const sessions = useFocusSessions(userId);
  // Today and tomorrow, so tomorrow's first event rings even if the app stays closed.
  const calendar = useCalendarEvents(day, 2);

  const lists: PressLists = useMemo(
    () => ({
      tasks: { rows: tasks.rows, status: tasks.status, error: tasks.error },
      habits: { rows: habits.rows, status: habits.status, error: habits.error },
      logs: { rows: logs.rows, status: logs.status, error: logs.error },
      sessions: { rows: sessions.rows, status: sessions.status, error: sessions.error },
    }),
    [
      tasks.rows, tasks.status, tasks.error,
      habits.rows, habits.status, habits.error,
      logs.rows, logs.status, logs.error,
      sessions.rows, sessions.status, sessions.error,
    ]
  );

  useLaunches();
  const waiting = usePresses(userId, lists, tasks.stale);
  usePhonePlan({ userId, day, lists, calendar, waiting });
  useStopWebPush(userId);
  usePhoneSeen(userId);
  return null;
}
