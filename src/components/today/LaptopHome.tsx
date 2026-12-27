"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ButtonLink, Empty, LoadState, Mon, pottoFor, Row, type Loadable } from "@/components/retro";
import { comingUp, habitsToday, shortDay } from "@/lib/glance";
import type { Task } from "@/lib/queries";
import { clock } from "@/lib/taskWhen";
import { dayKey, dueDayKey } from "@/lib/dates";
import { lateSince, type AgendaItem, type DeadlineItem, type HabitItem, type TaskItem } from "@/lib/timeline";
import { LoadNotes, type LoadPart } from "./LoadNotes";
import type { TodayLists } from "./useToday";
import { World, type WorldProps } from "./World";

export interface LaptopHomeProps extends WorldProps {
  lists: TodayLists;
  parts: LoadPart[];
  onToggle: (item: AgendaItem) => void;
  onOpenTask: (task: Task) => void;
  /** Moves everything late to today. */
  onMoveLate: () => void;
  /** The morning plan or evening wrap-up, when it is time for it. */
  checkin: ReactNode;
}

/**
 * Today on a laptop: everything at a glance, without scrolling. The day itself
 * is on top; below it is what has no time, today's habits and the next days.
 */
export function LaptopHome({ lists, parts, onToggle, onOpenTask, onMoveLate, checkin, ...world }: LaptopHomeProps) {
  const { tasks, habits, logs, calendar, subjects, assignments, assessments } = lists;
  const { now, day, whole, known, onOpen } = world;
  const router = useRouter();

  const deadlines = day.upNext.filter((item): item is DeadlineItem => item.source === "deadline" && Boolean(item.assignment) && item.days <= 0);
  const todo: (TaskItem | DeadlineItem)[] = [...day.anytime, ...deadlines, ...day.overdue];
  const late = whole.overdue.length;
  const pots = habitsToday(whole, habits.rows);
  const soon = comingUp({
    now,
    tasks: tasks.rows,
    events: calendar.events,
    assignments: assignments.rows,
    assessments: assessments.rows,
    subjects: subjects.rows,
  });

  return (
    <div className="flex h-full flex-col">
      <World {...world} />
      <div className="shrink-0 border-t-3 border-line [&:not(:empty)]:border-b-3 [&:not(:empty)]:pb-4">
        <LoadNotes parts={tasks.stale ? parts.filter((part) => !part.state.stale) : parts} />
      </div>
      <div className="grid min-h-[212px] flex-1 grid-cols-[1.35fr_1.05fr_1.1fr]">
        <Panel
          title="To do"
          href="/tasks"
          link="All tasks"
          action={
            late > 0 && (
              <button type="button" onClick={onMoveLate} className="min-h-[44px] whitespace-nowrap px-2 text-late">
                Move {late} late to today
              </button>
            )
          }
        >
          {checkin}
          <LoadState of={[tasks]} rows={3}>
            {todo.map((item) => (
              <Row
                key={item.key}
                dense
                kind="task"
                title={item.title}
                at={todoAt(item, now)}
                onToggle={() => onToggle(item)}
                onOpen={() => onOpen(item)}
              />
            ))}
            {todo.length === 0 && known !== "loading" && (
              <Empty>{day.upNext.some((item) => item.start !== null) ? "Everything else has a time." : "Nothing left to do today."}</Empty>
            )}
          </LoadState>
        </Panel>

        <Panel title="Habits" href="/habits" link="All habits">
          <PartState of={[habits, logs]}>
            {pots.length > 0 ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-x-2 gap-y-3 pt-1">
                {pots.map((item) => (
                  <li key={item.key}>
                    <Pot item={item} onToggle={() => onToggle(item)} />
                  </li>
                ))}
              </ul>
            ) : habits.rows.length > 0 ? (
              <Empty mon="potto2">Nothing to water today.</Empty>
            ) : (
              <Empty
                mon="potto0"
                action={
                  <ButtonLink href="/habits" kind="habit" icon="plus">
                    Add a habit
                  </ButtonLink>
                }
              >
                No habits yet.
              </Empty>
            )}
          </PartState>
        </Panel>

        <Panel title="Coming up" href="/calendar" link="Calendar">
          <PartState of={[tasks]}>
            {soon.map(({ key, title, kind, at, task, page }) => (
              <Row
                key={key}
                dense
                kind={kind}
                title={title}
                at={at}
                onOpen={() => (task ? onOpenTask(task) : router.push(`/${page}`))}
              />
            ))}
            {soon.length === 0 && known !== "loading" && <Empty mon="tock">Nothing in the next days.</Empty>}
          </PartState>
        </Panel>
      </div>
    </div>
  );
}

interface PanelProps {
  title: string;
  /** Where the whole list is. */
  href: string;
  link: string;
  action?: ReactNode;
  children: ReactNode;
}

function Panel({ title, href, link, action, children }: PanelProps) {
  return (
    <section aria-label={title} className="flex min-h-0 min-w-0 flex-col border-line [&:not(:first-child)]:border-l-3">
      <div className="flex shrink-0 items-center gap-1 pl-5 pr-3 pt-1 font-pixel text-pixel-sm text-dim">
        <h2 className="mr-auto whitespace-nowrap font-title text-section text-ink">{title}</h2>
        {action}
        <Link
          href={href}
          className={clsx("grid min-h-[44px] place-items-center whitespace-nowrap px-2 hover:text-ink", action && "max-xl:hidden")}
        >
          {link}
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3">{children}</div>
    </section>
  );
}

/** Waits for the lists. When one failed, the notice above the panels says so. */
function PartState({ of, children }: { of: Loadable[]; children: ReactNode }) {
  if (of.some((state) => state.status === "error")) return <p className="py-3 text-body-md text-dim">This did not load.</p>;
  if (of.some((state) => state.status === "loading")) return null;
  return <>{children}</>;
}

function todoAt(item: TaskItem | DeadlineItem, now: Date): ReactNode {
  if (item.source === "deadline") return item.days < 0 ? <Late>{shortDay(item.day, now)}</Late> : "Due today";
  const { task, start } = item;
  // Its time went by today.
  if (start !== null) return <Late>{clock(new Date(start))}</Late>;
  const since = lateSince(task);
  if (since && since < dayKey(now) && (!task.due_date || dueDayKey(task.due_date) < dayKey(now))) return <Late>{shortDay(since, now)}</Late>;
  if (!task.due_date) return undefined;
  const due = dueDayKey(task.due_date);
  return due === dayKey(now) ? "Due today" : `Due ${shortDay(due, now)}`;
}

const Late = ({ children }: { children: ReactNode }) => <span className="text-late">Late, {children}</span>;

function Pot({ item, onToggle }: { item: HabitItem; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={item.done}
      aria-label={`${item.title}, ${potText(item)}`}
      onClick={onToggle}
      className={clsx("k-habit grid w-full justify-items-center px-1 pb-2 pt-1.5 text-center", item.done ? "bg-panel" : "hover:bg-panel-low")}
    >
      <Mon name={pottoFor(item.streak)} size={60} className={item.done ? "animate-bob" : undefined} />
      <span className="mt-1.5 line-clamp-2 break-words text-[15px] font-semibold leading-tight">{item.title}</span>
      <span className="mt-0.5 font-pixel text-pixel-sm text-kind-ink">{potText(item)}</span>
    </button>
  );
}

function potText({ habit, done, count, streak }: HabitItem): string {
  if (done) return "Done";
  if (habit.frequency !== "daily") return `${count} of ${habit.target_count} this ${habit.frequency === "weekly" ? "week" : "month"}`;
  if (habit.target_count > 1) return `${count} of ${habit.target_count}`;
  if (streak > 0) return streak === 1 ? "1 day" : `${streak} days`;
  return "Not yet";
}
