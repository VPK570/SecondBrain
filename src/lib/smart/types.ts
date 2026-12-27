import type { AiItem } from "@/lib/ai/schema";
import type { CalendarItem } from "@/lib/calendarEvent";
import type { HabitLog, Habit } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";
import type { QuickAddProject } from "@/lib/parseQuickAdd";

export type ThingKind = "task" | "event" | "habit" | "note";

/** Points at something the user already has. */
export interface ThingRef {
  kind: ThingKind;
  id: string;
  title: string;
}

/** Something new. Tasks and notes look the same whether the phone or Gemini read them. */
export interface NewThing extends Omit<AiItem, "type"> {
  type: AiItem["type"] | "event";
  /** Events only: when it ends, as `due_date` is written. */
  end?: string | null;
  /** For tasks that repeat, as in tasks.recurrence_rule. */
  recurrence_rule?: string | null;
  estimated_minutes?: number | null;
}

/** A local day, a local time in minutes after midnight, or both. */
export interface When {
  day: string | null;
  minutes: number | null;
}

export interface Edit {
  title?: string;
  priority?: "low" | "medium" | "high";
  project_id?: string;
}

export type Change =
  | { action: "finish"; item: ThingRef }
  | { action: "delete"; item: ThingRef }
  | { action: "move"; item: ThingRef; to: When }
  | { action: "snooze"; item: ThingRef; until: string }
  | { action: "edit"; item: ThingRef; edit: Edit };

export interface SavePlan {
  kind: "save";
  things: NewThing[];
  /** Something worth knowing before it is saved, such as a #project that doesn't exist. */
  hint?: string;
}

export interface ChangePlan {
  kind: "change";
  changes: Change[];
  /** New things asked for in the same breath: "finished the sheet, remind me to hand it in". */
  things?: NewThing[];
  /** Someone other than the user's own words had a hand in it, so check before doing it. */
  unsure?: boolean;
}

export interface AnswerPlan {
  kind: "answer";
  title: string;
  lines: string[];
  /** The task it is about, for an "Open" button. */
  open?: ThingRef;
}

export interface Option {
  label: string;
  plan: SavePlan | ChangePlan;
}

export interface UnclearPlan {
  kind: "unclear";
  /** What to ask, or why it can't be done. */
  title: string;
  lines: string[];
  options: Option[];
  /** Gemini may understand it, so ask there before asking the user. */
  askAi: boolean;
  /** It was a question, so there is nothing to save as a task. */
  question?: boolean;
}

export type SmartPlan = SavePlan | ChangePlan | AnswerPlan | UnclearPlan;

export interface SmartNote {
  id: string;
  title: string;
  body: string;
}

/** Time spent on something, from the focus timer. */
export interface SmartSession {
  title: string;
  started_at: string;
  minutes: number;
}

/** The rows on this device. A list that isn't ready must never be read as empty. */
export interface SmartContext {
  now: Date;
  tasks: Task[];
  projects: QuickAddProject[];
  habits: Habit[];
  habitLogs: HabitLog[];
  notes: SmartNote[];
  events: CalendarItem[];
  sessions: SmartSession[];
  ready: { tasks: boolean; habits: boolean; notes: boolean; events: boolean; focus: boolean };
  /** False when Google Calendar isn't connected, null when that isn't known. */
  calendarConnected: boolean | null;
  /** Events are loaded from this day, up to but not including the other. */
  eventsFrom: string;
  eventsUntil: string;
}
