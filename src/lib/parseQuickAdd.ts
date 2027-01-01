import * as chrono from "chrono-node";
import { timedValue } from "@/lib/recurrence";

export type Priority = "low" | "medium" | "high";

export interface QuickAddProject {
  id: string;
  title: string;
}

export interface QuickAddResult {
  /** Text with recognised tokens removed and whitespace collapsed. */
  title: string;
  /** "YYYY-MM-DD" for all-day, full ISO string when a time was given. */
  dueDate: string | null;
  /** The phrase chrono matched, e.g. "tomorrow 5pm". */
  dueText: string | null;
  hasTime: boolean;
  priority: Priority | null;
  project: QuickAddProject | null;
  /** "#tag" typed that didn't match any project. */
  unknownProject: string | null;
}

const PRIORITY_TOKENS: Record<string, Priority> = {
  "!high": "high",
  "!h": "high",
  "!1": "high",
  "!!!": "high",
  "!medium": "medium",
  "!med": "medium",
  "!m": "medium",
  "!2": "medium",
  "!!": "medium",
  "!low": "low",
  "!l": "low",
  "!3": "low",
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function toLocalDateString(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function normalise(s: string) {
  return s.toLowerCase().replace(/[\s_-]+/g, "");
}

export function matchProject(tag: string, projects: QuickAddProject[]): QuickAddProject | null {
  const t = normalise(tag);
  if (!t) return null;
  return (
    projects.find((p) => normalise(p.title) === t) ??
    projects.find((p) => normalise(p.title).startsWith(t)) ??
    null
  );
}

/**
 * Parse quick-capture text such as
 *   "Submit physics lab tomorrow 5pm !high #school"
 * into a title, due date, priority and project.
 */
export function parseQuickAdd(
  input: string,
  projects: QuickAddProject[] = [],
  now: Date = new Date()
): QuickAddResult {
  let text = ` ${input} `;
  let priority: Priority | null = null;
  let project: QuickAddProject | null = null;
  let unknownProject: string | null = null;

  // Priority: first matching !token wins; all are stripped.
  text = text.replace(/(^|\s)(!{1,3}[a-z0-9]*)(?=\s)/gi, (whole, lead: string, tok: string) => {
    const p = PRIORITY_TOKENS[tok.toLowerCase()];
    if (!p) return whole;
    priority ??= p;
    return lead;
  });

  // Project: #tag (letters, digits, - and _).
  text = text.replace(/(^|\s)#([\w\u00C0-\uFFFF-]+)(?=\s)/g, (whole, lead: string, tag: string) => {
    if (project) return whole;
    const match = matchProject(tag, projects);
    if (match) {
      project = match;
      return lead;
    }
    unknownProject ??= tag;
    return whole;
  });

  // Date: first chrono result, always in the future.
  let dueDate: string | null = null;
  let dueText: string | null = null;
  let hasTime = false;
  const results = chrono.parse(text, now, { forwardDate: true });
  const r = results[0];
  if (r) {
    const date = r.start.date();
    hasTime = r.start.isCertain("hour");
    dueDate = hasTime ? timedValue(date) : toLocalDateString(date);
    dueText = r.text;
    // The word that led to the date goes with it: "pay rent by", "submit form due", "due by".
    // The same words elsewhere belong to the title.
    const before = text.slice(0, r.index).replace(/(?:\s+due)?\s+(?:on|by|at|due|for)\s*$/i, "");
    text = `${before} ${text.slice(r.index + r.text.length)}`;
  }

  const title = text.replace(/\s+/g, " ").trim();

  return { title, dueDate, dueText, hasTime, priority, project, unknownProject };
}

/** Short human label for a parsed due date, e.g. "Tomorrow 17:00" or "Fri 26 Dec". */
export function formatDueChip(result: Pick<QuickAddResult, "dueDate" | "hasTime">, now: Date = new Date()) {
  if (!result.dueDate) return null;
  const d = result.hasTime ? new Date(result.dueDate) : new Date(`${result.dueDate}T00:00:00`);
  const today = toLocalDateString(now);
  const tomorrow = toLocalDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const day = toLocalDateString(d);
  const dayLabel =
    day === today
      ? "Today"
      : day === tomorrow
        ? "Tomorrow"
        : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  if (!result.hasTime) return dayLabel;
  return `${dayLabel} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
