import Link from "next/link";
import clsx from "clsx";
import { kinds, Mon, type Kind } from "@/components/retro";
import { clock } from "@/lib/taskWhen";
import type { Day } from "@/lib/timeline";
import type { TodayLists } from "./useToday";

/** Four links with one number each: tasks, calendar, habits and notes. */
export function Tiles({ day, lists }: { day: Day; lists: TodayLists }) {
  const { tasks, calendar, habits, logs, notes } = lists;
  const taskCount = day.upNext.concat(day.anytime, day.overdue).filter((item) => item.source === "task").length;
  const event = day.upNext.find((item) => item.source === "event" && item.start !== null);
  const eventTime = event ? clock(new Date(event.start!)).replace(/ [ap]m$/, "") : "Free";
  const habitsToday = day.upNext.concat(day.earlier).filter((item) => item.source === "habit");
  const habitsDone = habitsToday.filter((item) => item.done).length;
  const habitStatus = habits.status === "ready" ? logs.status : habits.status;

  return (
    <nav aria-label="Your lists" className="grid grid-cols-4 border-b-3 border-line">
      <Tile kind="task" href="/tasks" label="Tasks" status={tasks.status} value={`${taskCount} left`} />
      <Tile
        kind="event"
        href="/calendar"
        label="Calendar"
        status={calendar.status}
        value={calendar.connected ? eventTime : OPEN}
      />
      <Tile
        kind="habit"
        href="/habits"
        label="Habits"
        status={habitStatus}
        value={habitsToday.length ? `${habitsDone} of ${habitsToday.length}` : OPEN}
      />
      <Tile kind="note" href="/notes" label="Notes" status={notes.status} value={String(notes.notes.length)} />
    </nav>
  );
}

/** For when there is no number to show. The tile is still a link. */
const OPEN = "Open";

interface TileProps {
  kind: Kind;
  href: string;
  label: string;
  status: "loading" | "ready" | "error";
  value: string;
}

function Tile({ kind, href, label, status, value }: TileProps) {
  return (
    <Link
      href={href}
      className={clsx(
        kinds[kind].className,
        "grid justify-items-center border-line px-0.5 pb-[9px] pt-2.5 text-center font-pixel text-pixel-sm text-dim [&:not(:first-child)]:border-l-3"
      )}
    >
      <Mon name={kinds[kind].mon} className="mb-[5px]" />
      <b className="text-pixel text-kind-ink">{status === "ready" ? value : status === "error" ? OPEN : "\u00a0"}</b>
      {label}
    </Link>
  );
}
