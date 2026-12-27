"use client";

import { useMemo } from "react";
import { useCalendarEvents } from "@/lib/calendarClient";
import { shiftDay } from "@/lib/calendarEvent";
import { dayKey } from "@/lib/dates";
import { focusMinutes, useFocusSessions } from "@/lib/focus";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import { useNotes } from "@/lib/notes";
import { useProjects, useTasks } from "@/lib/queries";
import type { SmartRows } from "@/lib/smart/run";
import { useNow } from "@/lib/useNow";

const CALENDAR_DAYS = 14;

/** Everything the box can see and change, from the lists that are on this device. */
export function useSmartRows(userId: string): SmartRows {
  const now = useNow();
  const today = dayKey(now);
  const tasks = useTasks(userId);
  const { projects } = useProjects(userId);
  const habits = useHabits(userId);
  const logs = useHabitLogs(userId);
  const notes = useNotes(userId);
  const focus = useFocusSessions(userId);
  const { events, connected, status: calendar } = useCalendarEvents(today, CALENDAR_DAYS);

  return useMemo(
    () => ({
      now,
      tasks: tasks.rows,
      projects,
      habits: habits.rows,
      habitLogs: logs.rows,
      notes: notes.rows,
      events,
      sessions: focus.rows.map((session) => ({
        title: session.title,
        started_at: session.started_at,
        minutes: focusMinutes(session, now),
      })),
      ready: {
        tasks: tasks.status === "ready",
        habits: habits.status === "ready" && logs.status === "ready",
        notes: notes.status === "ready",
        events: calendar === "ready",
        focus: focus.status === "ready",
      },
      calendarConnected: connected,
      eventsFrom: today,
      eventsUntil: shiftDay(today, CALENDAR_DAYS),
    }),
    [now, today, tasks, projects, habits, logs, notes, focus, events, connected, calendar]
  );
}
