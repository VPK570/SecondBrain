// Says what a plan will do, in a few words.
import { dayKey } from "@/lib/dates";
import { describeRule } from "@/lib/recurrence";
import type { Change, ChangePlan, NewThing, SmartContext, SmartPlan, ThingKind } from "./types";
import { clock, dayText, dueText, minutesOf, whenText } from "./when";

type Names = Pick<SmartContext, "now" | "projects">;

function repeatText(rule: string, due: string | null): string {
  const words = describeRule(rule).replace("Weekly on ", "every ").replace("Every day", "every day").replace("Weekdays", "weekdays").replace("Monthly on day", "every month on day");
  return due && due.indexOf("T") !== -1 ? `${words} at ${clock(new Date(due))}` : words;
}

/** "Task, tomorrow 5:00 pm, high" */
export function thingText(thing: NewThing, { now, projects }: Names): string {
  if (thing.type === "note") return "Note";
  if (thing.type === "idea") return "Idea, in Notes";
  const project = projects.filter((p) => p.id === thing.project_id)[0];
  const end = thing.type === "event" && thing.end && thing.end.indexOf("T") !== -1 ? ` to ${clock(new Date(thing.end))}` : "";
  const when = thing.recurrence_rule ? repeatText(thing.recurrence_rule, thing.due_date) : thing.due_date ? dueText(thing.due_date, now) + end : "no date";
  return [thing.type === "event" ? "Event" : "Task", when, thing.priority && `${thing.priority} priority`, project?.title].filter(Boolean).join(", ");
}

/** Snoozing to a day is stored as its midnight. */
export function untilText(until: string, now: Date): string {
  const at = new Date(until);
  return minutesOf(at) === 0 ? dayText(dayKey(at), now) : dueText(until, now);
}

/** "Move Gym to Friday 6:00 pm" */
export function changeText(change: Change, now: Date): string {
  const { title } = change.item;
  switch (change.action) {
    case "finish":
      return `Finish ${title}`;
    case "delete":
      return `Delete ${title}`;
    case "move":
      return `Move ${title} to ${whenText(change.to, now)}`;
    case "snooze":
      return `Snooze ${title} until ${untilText(change.until, now)}`;
    case "edit":
      if (change.edit.title) return `Rename ${title} to ${change.edit.title}`;
      return change.edit.priority ? `Make ${title} ${change.edit.priority} priority` : `Move ${title} to another project`;
  }
}

/** Deleting, changing several things and doubtful changes wait for a yes. */
export const mustAsk = (plan: { changes: Change[]; unsure?: boolean }) =>
  Boolean(plan.unsure) || plan.changes.length > 1 || plan.changes.some((c) => c.action === "delete");

/** The line above the box while typing. */
export function planText(plan: SmartPlan, names: Names): string {
  switch (plan.kind) {
    case "save":
      return [plan.things.map((t) => thingText(t, names)).join(" and "), plan.hint].filter(Boolean).join(", ");
    case "change": {
      const [first] = plan.changes;
      const text = plan.changes.length === 1 ? changeText(first, names.now) : `${plan.changes.length} changes`;
      return mustAsk(plan) ? `${text}, asks first` : text;
    }
    case "answer":
      return "Question";
    case "unclear":
      if (plan.question) return "Question";
      if (plan.askAi) return "I'll work this one out";
      return plan.options.length > 1 ? "I'll ask which" : "Not sure yet";
  }
}

/** Whose colour and creature it gets. */
export function planKind(plan: SmartPlan): ThingKind {
  if (plan.kind === "save") {
    const { type } = plan.things[0];
    return type === "idea" ? "note" : type;
  }
  return plan.kind === "change" ? plan.changes[0].item.kind : "event";
}

/** What a change did, for the card about it. */
export function doneText(change: Change, now: Date): string {
  switch (change.action) {
    case "finish":
      return "Done";
    case "delete":
      return "Deleted";
    case "move":
      return `Moved to ${whenText(change.to, now)}`;
    case "snooze":
      return `Snoozed until ${untilText(change.until, now)}`;
    case "edit":
      if (change.edit.title) return `Renamed to ${change.edit.title}`;
      return change.edit.priority ? `Now ${change.edit.priority} priority` : "Moved to another project";
  }
}

/** The question before a change that needs a yes. */
export function askText(plan: ChangePlan, now: Date): { title: string; lines: string[]; yes: string; no: string; danger: boolean } {
  const { changes } = plan;
  const gone = changes.filter((change) => change.action === "delete").length;
  if (changes.length === 1) {
    const [change] = changes;
    return gone
      ? { title: `Delete ${change.item.title}?`, lines: ["Deleting always asks first."], yes: "Delete", no: "Keep it", danger: true }
      : { title: `${changeText(change, now)}?`, lines: [], yes: "Yes, do it", no: "Leave it", danger: false };
  }
  return {
    title: gone === changes.length ? `Delete these ${gone}?` : `Make these ${changes.length} changes?`,
    lines: changes.map((change) => (gone === changes.length ? change.item.title : changeText(change, now))),
    yes: gone === changes.length ? `Delete ${gone}` : "Yes, do it",
    no: gone === changes.length ? "Keep them" : "Leave them",
    danger: gone > 0,
  };
}
