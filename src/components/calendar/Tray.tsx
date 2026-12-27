import type { PointerEvent, RefObject } from "react";
import Link from "next/link";
import clsx from "clsx";
import { taskMinutes } from "@/lib/calendarLayout";
import type { Task } from "@/lib/queries";
import type { DragItem } from "./useGridDrag";

/** More than anyone wants to look through here. The Tasks page has the rest. */
const MOST = 20;

interface TrayProps {
  trayRef?: RefObject<HTMLElement | null>;
  tasks: Task[];
  /** In the side panel of a computer. Otherwise it sticks to the bottom of the screen. */
  side?: boolean;
  onPick: (event: PointerEvent, item: DragItem) => void;
  onOpen: (task: Task) => void;
}

/** Tasks that have no time yet, ready to be dragged onto the hours or tapped for a free time. */
export function Tray({ trayRef, tasks, side, onPick, onOpen }: TrayProps) {
  if (!tasks.length) return null;
  const rest = tasks.length - MOST;
  const box = "pixel-box flex min-h-[44px] items-center px-[13px] font-pixel text-[19px] leading-[1.2]";
  return (
    <section
      ref={trayRef}
      aria-label="Tasks without a time"
      className={clsx("bg-bg", side ? "px-3 pb-6 pt-3" : "sticky bottom-0 z-20 border-t-3 border-line pb-3 pt-2.5")}
    >
      <p className={clsx("font-pixel text-[19px] leading-[1.2] text-dim", !side && "px-4")}>
        {side ? "Drag a task onto a free time" : "Hold a task and drag it, or tap it"}
      </p>
      <div
        className={clsx(
          "mt-1.5 p-[3px]",
          side
            ? "flex flex-col gap-3"
            : // Sideways, so that long names or many tasks can't push the hours off the screen.
              clsx(
                "no-scrollbar grid grid-flow-col justify-start gap-3 overflow-x-auto px-4",
                tasks.length > 2 && "[@media(min-height:800px)]:grid-rows-2"
              )
        )}
      >
        {tasks.slice(0, MOST).map((task) => (
          <button
            key={task.id}
            type="button"
            onPointerDown={(event) =>
              onPick(event, { key: `t:${task.id}`, title: task.title, kind: "task", minutes: taskMinutes(task), grab: 0 })
            }
            onClick={() => onOpen(task)}
            className={clsx(
              box,
              "cursor-grab select-none bg-task text-left text-on-fill [--b:rgb(var(--edge))] active:translate-y-[3px]",
              "dark:[--b:rgb(var(--task)/0.45)]",
              side ? "w-full" : "max-w-[230px] touch-pan-x"
            )}
          >
            <span className="min-w-0 truncate">{task.title}</span>
          </button>
        ))}
        {rest > 0 && (
          <Link href="/tasks" className={clsx(box, "whitespace-nowrap bg-panel text-ink")}>
            {rest} more
          </Link>
        )}
      </div>
    </section>
  );
}
