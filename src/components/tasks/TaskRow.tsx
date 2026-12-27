"use client";

import { memo } from "react";
import clsx from "clsx";
import { Icon, SwipeRow } from "@/components/retro";
import type { Task } from "@/lib/queries";
import { isDone, rowText, type GroupBy } from "@/lib/taskList";

/** Keep these the same between renders, or every row draws again. */
export interface TaskRowActions {
  toggle: (task: Task) => void;
  tomorrow: (task: Task) => void;
  open: (task: Task) => void;
  select: (task: Task) => void;
}

export interface TaskRowProps {
  task: Task;
  by: GroupBy | "board";
  actions: TaskRowActions;
  /** true or false while several are being picked. */
  selected?: boolean;
}

export const TaskRow = memo(function TaskRow({ task, by, actions, selected }: TaskRowProps) {
  const { sub, at } = rowText(task, by);
  const done = isDone(task);
  if (selected !== undefined) {
    return <PickRow title={task.title} sub={sub} at={at} done={done} selected={selected} onPick={() => actions.select(task)} />;
  }
  return (
    <SwipeRow
      kind="task"
      title={task.title}
      sub={sub}
      at={at}
      done={done}
      onToggle={() => actions.toggle(task)}
      onSnooze={done ? undefined : () => actions.tomorrow(task)}
      onOpen={() => actions.open(task)}
    />
  );
});

interface PickRowProps {
  title: string;
  sub: string;
  at: string;
  done: boolean;
  selected: boolean;
  onPick: () => void;
}

/** A row that can only be picked. The whole row is the check box. */
function PickRow({ title, sub, at, done, selected, onPick }: PickRowProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      aria-label={title}
      onClick={onPick}
      className={clsx(
        "k-event -mx-1.5 grid min-h-[56px] w-[calc(100%+12px)] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2.5 px-1.5 py-0.5 text-left outline-offset-[-3px]",
        selected && "bg-panel"
      )}
    >
      <span className="grid h-11 w-11 place-items-center">
        <span
          className={clsx(
            "pixel-box tick grid h-[22px] w-[22px] place-items-center rounded-none",
            selected ? "tick-on text-on-fill" : "text-transparent"
          )}
        >
          <Icon name="check" size={18} weight={4} />
        </span>
      </span>
      <span className="min-w-0 py-[5px]">
        <span className={clsx("block break-words text-row", done && "text-dim line-through decoration-2")}>{title}</span>
        {sub && <span className="block text-sub text-dim">{sub}</span>}
      </span>
      <span className="whitespace-nowrap font-pixel text-[19px] leading-[1.2] text-task-ink">{at}</span>
    </button>
  );
}
