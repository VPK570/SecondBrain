import { Row, SwipeRow } from "@/components/retro";
import { dayKey, dueDayKey } from "@/lib/dates";
import { getProjectName } from "@/lib/getProjectName";
import { clock, dayInText, dayName } from "@/lib/taskWhen";
import { lateSince, type AgendaItem, type DeadlineItem, type EventItem, type HabitItem, type TaskItem } from "@/lib/timeline";

export interface AgendaActions {
  onToggle: (item: AgendaItem) => void;
  onTomorrow: (item: TaskItem) => void;
  onOpen: (item: AgendaItem) => void;
}

interface AgendaRowProps extends AgendaActions {
  item: AgendaItem;
  now: Date;
  /** In the overdue list: say which day it was for. */
  late?: boolean;
}

/** One line of the day, whatever kind of thing it is. */
export function AgendaRow({ item, now, late, onToggle, onTomorrow, onOpen }: AgendaRowProps) {
  const shared = { title: item.title, done: item.done, onOpen: () => onOpen(item) };
  const toggle = () => onToggle(item);

  if (item.source === "event") return <Row {...shared} kind="event" sub={eventSub(item, now)} at={eventAt(item, now)} />;
  if (item.source === "habit") return <SwipeRow {...shared} kind="habit" sub={habitSub(item)} onToggle={toggle} />;
  if (item.source === "deadline") {
    const sub = [item.assignment ? "Assignment" : item.subject ? "Test" : "Exam", item.subject].filter(Boolean).join(", ");
    const at = deadlineAt(item, now);
    if (!item.assignment) return <Row {...shared} kind="event" sub={sub} at={at} />;
    return <SwipeRow {...shared} kind="task" sub={sub} at={at} onToggle={toggle} />;
  }
  return (
    <SwipeRow
      {...shared}
      kind="task"
      sub={taskSub(item, now, late)}
      at={item.start !== null ? clock(new Date(item.start)) : dueToday(item, now) ? "Due today" : undefined}
      onToggle={toggle}
      onSnooze={item.done ? undefined : () => onTomorrow(item)}
    />
  );
}

const joined = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

const dueToday = ({ task, done }: TaskItem, now: Date) => !done && task.due_date !== null && dueDayKey(task.due_date) === dayKey(now);

function taskSub(item: TaskItem, now: Date, late?: boolean) {
  const { task } = item;
  const due = task.due_date ? dueDayKey(task.due_date) : null;
  const when =
    late && item.start === null
      ? dayName(lateSince(task), now)
      : !item.done && due && due !== dayKey(now) && `Due ${dayInText(due, now)}`;
  return joined(when, getProjectName(task, null));
}

function eventAt({ event, start }: EventItem, now: Date) {
  if (event.allDay) return "All day";
  const at = new Date(start!);
  return dayKey(at) < dayKey(now) ? dayName(dayKey(at), now) : clock(at);
}

function eventSub({ event, start, end, done }: EventItem, now: Date) {
  const until = !event.allDay && end! > start! && `${start! <= now.getTime() && !done ? "On now, until" : "Until"} ${clock(new Date(end!))}`;
  return joined(until, event.location) || undefined;
}

function habitSub({ habit, streak, count, done }: HabitItem) {
  if (habit.frequency !== "daily") {
    return `${count} of ${habit.target_count} this ${habit.frequency === "weekly" ? "week" : "month"}`;
  }
  return joined(habit.target_count > 1 && !done && `${count} of ${habit.target_count}`, streak > 0 && `${streak}-day streak`) || undefined;
}

function deadlineAt({ day, days }: DeadlineItem, now: Date) {
  if (days < 0) return "Late";
  if (days === 0) return "Due today";
  return days === 1 ? "Tomorrow" : dayName(day, now).split(" ")[0];
}
