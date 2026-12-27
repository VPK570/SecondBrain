// Turns rows of every kind into things Search can find and show. Pure.
import type { Kind } from "@/components/retro/kinds";
import type { IconName } from "@/components/retro/Icon";
import { dayKey, dueDayKey } from "@/lib/dates";
import { getProjectName } from "@/lib/getProjectName";
import type { Habit } from "@/lib/habitQueries";
import type { NavItem } from "@/lib/navConfig";
import type { Note } from "@/lib/notes";
import { notePreview, noteTitle, shorten } from "@/lib/noteText";
import type { InboxItem, Project, Subject, Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";
import { SYNCED_TASK_PREFIX, type CalendarEvent } from "@/lib/schedule";
import type { SearchDoc } from "@/lib/search";
import { clock, dayName } from "@/lib/taskWhen";

export interface FoundDoc extends SearchDoc {
  icon: IconName;
  /** Whose colour it has. Pages have none. */
  kind?: Kind;
  /** The small line under the title. */
  sub: string;
  /** Where it opens. A task has none: it opens on top of the page. */
  href?: string;
}

const list = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

export function taskDoc(task: Task): FoundDoc {
  const project = getProjectName(task, null);
  const done = task.status === "done";
  const due = !done && task.due_date ? `due ${dayName(dueDayKey(task.due_date))}` : null;
  return {
    type: "task",
    id: task.id,
    title: task.title,
    text: project ?? "",
    at: task.updated_at ?? task.created_at,
    done,
    icon: done ? "check" : "list",
    kind: "task",
    sub: list(done ? "Finished task" : "Task", project, due),
  };
}

export function noteDoc(note: Note): FoundDoc {
  return {
    type: "note",
    id: note.id,
    title: noteTitle(note),
    text: note.body,
    at: note.updated_at,
    icon: "note",
    kind: "note",
    sub: list("Note", notePreview(note)),
    href: `/notes?id=${note.id}`,
  };
}

export function projectDoc(project: Project): FoundDoc {
  const done = project.status === "completed" || project.status === "archived";
  return {
    type: "project",
    id: project.id,
    title: project.title,
    at: project.created_at,
    done,
    icon: "folder",
    kind: "task",
    sub: done ? "Finished project" : "Project",
    href: `/project?id=${project.id}`,
  };
}

export function habitDoc(habit: Habit): FoundDoc {
  return {
    type: "habit",
    id: habit.id,
    title: habit.name,
    at: habit.created_at,
    icon: "loop",
    kind: "habit",
    sub: "Habit",
    href: "/habits",
  };
}

export function inboxDoc(item: InboxItem): FoundDoc {
  return {
    type: "inbox",
    id: item.id,
    title: shorten(item.body.trim().split("\n")[0], 80),
    text: item.body,
    at: item.created_at,
    icon: "inbox",
    kind: "note",
    sub: "In your inbox",
    href: "/inbox",
  };
}

export function subjectDoc(subject: Subject): FoundDoc {
  return {
    type: "subject",
    id: subject.id,
    title: subject.name,
    at: subject.created_at,
    icon: "book",
    kind: "event",
    sub: "Study subject",
    href: "/study",
  };
}

export function eventDoc(event: CalendarEvent, now = new Date()): FoundDoc {
  const start = event.allDay || isAllDayValue(event.start) ? null : new Date(event.start);
  const day = start ? dayKey(start) : event.start.slice(0, 10);
  const from = start ?? new Date(`${day}T00:00:00`);
  const end = new Date(event.allDay ? `${event.end.slice(0, 10)}T00:00:00` : event.end);
  return {
    type: "event",
    id: `${event.calendarId}:${event.id}:${event.start}`,
    title: event.title,
    text: event.location ?? "",
    // The event closest to now comes first, whether it is ahead or behind.
    at: new Date(now.getTime() - Math.abs(from.getTime() - now.getTime())).toISOString(),
    done: end <= now,
    icon: "calendar",
    kind: "event",
    sub: list("Calendar", dayName(day, now), start && clock(start)),
    href: `/calendar?day=${day}`,
  };
}

export function pageDoc(item: NavItem): FoundDoc {
  return {
    type: "page",
    id: item.href,
    title: item.label,
    icon: item.icon,
    sub: item.hint ?? "Page",
    href: item.href,
  };
}

/**
 * Calendar events out of everything that was loaded for the calendar. The same
 * event is in several answers. The app's own events for tasks are left out,
 * because the task itself is found.
 */
export function eventsIn(answers: unknown[]): CalendarEvent[] {
  const seen: Record<string, true> = {};
  const events: CalendarEvent[] = [];
  answers.forEach((answer) => {
    const found = (answer as { events?: unknown } | null)?.events;
    if (!Array.isArray(found)) return;
    (found as CalendarEvent[]).forEach((event) => {
      const key = `${event.calendarId}:${event.id}`;
      if (!event.start || seen[key] || event.title.indexOf(SYNCED_TASK_PREFIX) === 0) return;
      seen[key] = true;
      events.push(event);
    });
  });
  return events;
}
