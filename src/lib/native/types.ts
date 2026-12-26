export type ReminderKind = "task" | "event" | "habit";

export interface Reminder {
  id: string;
  title: string;
  /** When it rings, in milliseconds. */
  at: number;
  /** Rings again every 5 minutes, up to 6 times, until it is answered. */
  important?: boolean;
  kind: ReminderKind;
}

export interface NowInfo {
  /** Adds the Done and Start (or Stop) buttons. Leave it out for calendar events. */
  taskId?: string;
  title: string;
  /** What comes after it, such as "Gym, 6:00 PM". */
  next?: string;
  /** In the future: the line says "Next" and counts down to it. */
  startsAt?: number;
  /** The line counts down to this and then disappears. */
  endsAt?: number;
  /** Counts up from startsAt instead, until it is stopped. */
  timer?: boolean;
}

export interface HabitsInfo {
  done: number;
  total: number;
  /** The habits that are left today. */
  names: string[];
}

/** A button pressed in a notification. */
export interface PhoneAction {
  action: "done" | "snooze" | "start" | "stop";
  id: string;
  kind: ReminderKind;
  /** When it was pressed, in milliseconds. */
  at: number;
}

export interface PhoneStatus {
  notifications: boolean;
  exactAlarms: boolean;
  /** The scroll pause is switched on in Android's accessibility settings. */
  pauseService: boolean;
  usageAccess: boolean;
  /** Android won't stop the app to save battery. */
  batteryUnrestricted: boolean;
  /** The phone has speech to text. */
  speech: boolean;
  /** Such as "16". */
  androidVersion: string;
  /** Such as "samsung". */
  manufacturer: string;
}

export interface AppRef {
  pkg: string;
  label: string;
}

export interface PauseConfig {
  apps: AppRef[];
  /** How long the pause screen makes you wait. */
  seconds: number;
  /** How long the app then stays open without another pause. */
  allowMinutes: number;
  /** "15 minutes gone" after this long in the app. 0 turns it off. */
  nudgeMinutes: number;
}

export interface AppUsage extends AppRef {
  minutes: number;
}

/** What the app was opened for. */
export interface LaunchIntent {
  /** A page of the app, ready for router.push(). */
  path?: string;
  /** Text shared from another app. */
  text?: string;
}

export type WidgetKind = "now" | "habits" | "add";
