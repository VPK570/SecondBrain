// The reminder choices on this phone. They stay here, like the scroll pause: another
// device has its own reminders. PhoneSync gives them to the plan.

import { timeToMinutes } from "@/lib/push/time";
import { DEFAULT_PLAN, type PlanSettings } from "./plan";

export interface ReminderSettings
  extends Pick<PlanSettings, "eventLeadMinutes" | "habitTime" | "quietStart" | "quietEnd"> {
  /** High priority tasks ring again until they are answered. */
  repeatImportant: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  eventLeadMinutes: DEFAULT_PLAN.eventLeadMinutes,
  habitTime: DEFAULT_PLAN.habitTime,
  quietStart: DEFAULT_PLAN.quietStart,
  quietEnd: DEFAULT_PLAN.quietEnd,
  repeatImportant: true,
};

/** Quiet hours when they are switched on. */
export const QUIET_HOURS = { quietStart: "22:30", quietEnd: "07:00" };

const clock = (value: unknown, fallback: string | null): string | null => {
  if (value === null) return null;
  return typeof value === "string" && timeToMinutes(value) !== null ? value : fallback;
};

/** Reads what was saved, with the default in place of anything damaged. */
export function parseReminders(raw: string | null): ReminderSettings {
  let saved: Partial<Record<keyof ReminderSettings, unknown>> = {};
  try {
    saved = (JSON.parse(raw ?? "{}") as typeof saved | null) ?? {};
  } catch {
    // Damaged: same as nothing saved.
  }
  const lead = saved.eventLeadMinutes;
  const quietStart = clock(saved.quietStart, DEFAULT_REMINDERS.quietStart);
  const quietEnd = clock(saved.quietEnd, DEFAULT_REMINDERS.quietEnd);
  return {
    eventLeadMinutes:
      typeof lead === "number" && lead >= 0 && lead <= 24 * 60 ? lead : DEFAULT_REMINDERS.eventLeadMinutes,
    habitTime: clock(saved.habitTime, DEFAULT_REMINDERS.habitTime),
    // One end without the other isn't a range.
    quietStart: quietEnd === null ? null : quietStart,
    quietEnd: quietStart === null ? null : quietEnd,
    repeatImportant: saved.repeatImportant !== false,
  };
}

/** What syncPhone() takes. */
export function toPlanSettings({ repeatImportant, ...rest }: ReminderSettings): Partial<PlanSettings> {
  return repeatImportant ? rest : { ...rest, importantPriorities: [] };
}
