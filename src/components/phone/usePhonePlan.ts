"use client";

import { useEffect, useMemo, useState } from "react";
import type { CalendarState } from "@/lib/calendarClient";
import { syncPhone, type PhoneAction } from "@/lib/native";
import { planInput } from "@/lib/native/planInput";
import type { PressLists } from "@/lib/native/presses";
import { readSavedRows, writeSavedRows } from "@/lib/savedRows";
import type { CalendarEvent } from "@/lib/schedule";
import { useReminderSettings } from "./useReminderSettings";

/** Several lists often change together, so wait for them to settle. */
const SETTLE_MS = 600;

const NO_EVENTS: CalendarEvent[] = [];

/**
 * The events to remind about, or null while they load. If today's can't be loaded,
 * the last ones that could be are used, so their reminders stay on the phone.
 */
function useKnownEvents(userId: string, { events, status }: CalendarState): CalendarEvent[] | null {
  const key = `phoneEvents:${userId}`;
  useEffect(() => {
    if (status === "ready") writeSavedRows(key, events);
  }, [key, events, status]);
  return useMemo(() => {
    if (status === "loading") return null;
    return status === "ready" ? events : (readSavedRows<CalendarEvent>(key) ?? NO_EVENTS);
  }, [key, events, status]);
}

interface PhonePlan {
  userId: string;
  day: string;
  lists: PressLists;
  calendar: CalendarState;
  waiting: PhoneAction[];
}

// One at a time, or an older plan could overtake a newer one.
let sending: Promise<void> = Promise.resolve();

/** Sends the reminders, the Now line and the habits to the phone whenever they change. */
export function usePhonePlan({ userId, day, lists, calendar, waiting }: PhonePlan) {
  const [settings] = useReminderSettings();
  const events = useKnownEvents(userId, calendar);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const onVisibility = () => !document.hidden && setShown((n) => n + 1);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  /*
   * The phone forgets every reminder that isn't in the plan, so a list that is
   * still loading must never be sent. A list that failed has nothing saved on this
   * phone, so there is nothing of it to lose, and it must not silence the tasks.
   */
  const ready =
    lists.tasks.status === "ready" &&
    events !== null &&
    [lists.habits, lists.logs, lists.sessions].every((list) => list.status !== "loading");

  useEffect(() => {
    if (!ready || !events) return;
    let sent = false;
    const send = () => {
      if (sent) return;
      sent = true;
      sending = sending.then(() => syncPhone(planInput(lists, events, waiting, settings, new Date())));
    };
    const timer = setTimeout(send, SETTLE_MS);
    // Leaving right after a change: Android may close the app before the timer runs.
    const onVisibility = () => document.hidden && send();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ready, lists, events, waiting, settings, day, shown]);
}
