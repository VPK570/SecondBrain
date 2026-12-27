"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_REMINDERS, parseReminders, type ReminderSettings } from "@/lib/native/reminderSettings";

const KEY = "sb-phone-reminders:v1";
const CHANGED = "sb-phone-reminders";

let known: { raw: string | null; settings: ReminderSettings } | null = null;

function read(): ReminderSettings {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // Storage is blocked: use the defaults.
  }
  if (!known || known.raw !== raw) known = { raw, settings: parseReminders(raw) };
  return known.settings;
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

/** The reminder choices of this phone. Changing one also changes the reminders that are waiting. */
export function useReminderSettings(): [ReminderSettings, (patch: Partial<ReminderSettings>) => boolean] {
  const settings = useSyncExternalStore(subscribe, read, () => DEFAULT_REMINDERS);
  const save = useCallback((patch: Partial<ReminderSettings>) => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
    } catch {
      return false;
    }
    window.dispatchEvent(new Event(CHANGED));
    return true;
  }, []);
  return [settings, save];
}
