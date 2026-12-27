"use client";

import { useMemo } from "react";
import { useCalendarEvents } from "@/lib/calendarClient";
import { dayKey } from "@/lib/dates";
import { runningFocus, useFocusSessions, useStopForgotten } from "@/lib/focus";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import { useNotes } from "@/lib/notes";
import { useAssessments, useAssignments, useStudySessions, useSubjects, useTasks } from "@/lib/queries";
import { buildDay, heroView, withoutItem } from "@/lib/timeline";

/** Every list Today needs, sorted into a day. `calendarDays`: how many days of events to load, from today. */
export function useToday(userId: string, now: Date, calendarDays = 1) {
  const tasks = useTasks(userId);
  const habits = useHabits(userId);
  const logs = useHabitLogs(userId);
  const calendar = useCalendarEvents(dayKey(now), calendarDays);
  const subjects = useSubjects(userId);
  const assignments = useAssignments(userId);
  const assessments = useAssessments(userId);
  const focus = useFocusSessions(userId);
  // For the count on a tile and for the wrap-up. The day itself works without them.
  const notes = useNotes(userId);
  const study = useStudySessions(userId);
  useStopForgotten(userId, focus.sessions, now);

  const day = useMemo(
    () =>
      buildDay({
        now,
        tasks: tasks.rows,
        events: calendar.events,
        habits: habits.rows,
        logs: logs.rows,
        assignments: assignments.rows,
        assessments: assessments.rows,
        subjects: subjects.rows,
      }),
    [now, tasks.rows, calendar.events, habits.rows, logs.rows, assignments.rows, assessments.rows, subjects.rows]
  );
  const running = runningFocus(focus.sessions);
  const view = heroView(day, running, now);

  const parts = [
    { name: "your calendar", state: calendar },
    { name: "your habits", state: habits },
    { name: "your habits", state: logs },
    { name: "your study deadlines", state: subjects },
    { name: "your study deadlines", state: assignments },
    { name: "your study deadlines", state: assessments },
  ];
  const states = parts.map((part) => part.state.status).concat(tasks.status);
  const known: "loading" | "partial" | "all" =
    states.indexOf("loading") !== -1 ? "loading" : states.indexOf("error") !== -1 ? "partial" : "all";

  return {
    lists: { tasks, habits, logs, calendar, subjects, assignments, assessments, focus, notes, study },
    parts,
    /** loading: lists are on their way. partial: some failed, so nobody can say the day is done. */
    known,
    day,
    running,
    view,
    // The card at the top shows one item, so the lists leave it out.
    rest: withoutItem(day, "item" in view ? view.item?.key : undefined),
  };
}

export type TodayLists = ReturnType<typeof useToday>["lists"];
