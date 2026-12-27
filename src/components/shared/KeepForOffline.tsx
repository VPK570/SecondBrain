"use client";

import { useEffect, useState } from "react";
import { useCalendarEvents } from "@/lib/calendarClient";
import { MONTH_DAYS, monthStart } from "@/lib/calendarLayout";
import { dayKey } from "@/lib/dates";
import { useFocusSessions } from "@/lib/focus";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import { useNotes } from "@/lib/notes";
import { saveMissingPages } from "@/lib/offline/pages";
import {
  useAssessments,
  useAssignments,
  useInboxItems,
  useProjects,
  useStudySessions,
  useSubjects,
  useTasks,
  useTopics,
} from "@/lib/queries";
import { useUser } from "@/lib/session";

/** Long enough for the page that was opened to load first. */
const WAIT_MS = 6000;

/** Makes sure that every page opens without a connection, also those that weren't visited yet. */
export function KeepForOffline() {
  const { id: userId } = useUser();
  const [phase, setPhase] = useState<"waiting" | "loading" | "done">("waiting");

  useEffect(() => {
    if (phase !== "waiting") return;
    let timer: ReturnType<typeof setTimeout>;
    const later = () => {
      clearTimeout(timer);
      if (navigator.onLine !== false) timer = setTimeout(() => setPhase("loading"), WAIT_MS);
    };
    later();
    window.addEventListener("online", later);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", later);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "loading") return;
    // Asks the browser not to clear this site when the disk is full.
    void navigator.storage?.persist?.().catch(() => undefined);
    // The Android app has its pages inside, and development has no service worker.
    if (navigator.serviceWorker?.controller) void saveMissingPages().catch(() => undefined);
  }, [phase]);

  return phase === "loading" ? <LoadLists userId={userId} onDone={() => setPhase("done")} /> : null;
}

/** Loads each list once. The hooks save what they load, and share it with the page that is open. */
function LoadLists({ userId, onDone }: { userId: string; onDone: () => void }) {
  const lists = [
    useTasks(userId),
    useProjects(userId),
    useNotes(userId),
    useHabits(userId),
    useHabitLogs(userId),
    useInboxItems(userId),
    useFocusSessions(userId),
    useSubjects(userId),
    useTopics(userId),
    useStudySessions(userId),
    useAssessments(userId),
    useAssignments(userId),
    // The month in the calendar. Today takes its days from it when it has to.
    useCalendarEvents(monthStart(dayKey(new Date())), MONTH_DAYS),
  ];
  const isSettled = lists.every((list) => list.status !== "loading");
  useEffect(() => {
    if (isSettled) onDone();
  }, [isSettled, onDone]);
  return null;
}
