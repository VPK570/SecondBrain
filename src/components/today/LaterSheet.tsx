"use client";

import { Sheet } from "@/components/retro";
import { laterChoices, type LaterChoice } from "@/lib/dayPlan";
import type { Task } from "@/lib/queries";
import { clock } from "@/lib/taskWhen";

interface LaterSheetProps {
  task: Task | null;
  now: Date;
  onClose: () => void;
  onChoose: (task: Task, choice: LaterChoice) => void;
}

/** When to do a task instead. */
export function LaterSheet({ task, now, onClose, onChoose }: LaterSheetProps) {
  return (
    <Sheet open={task !== null} onClose={onClose} title="Do it later">
      {task && (
        <>
          <p className="mb-3 break-words text-[19px]">{task.title}</p>
          <ul>
            {laterChoices(task, now).map((choice) => (
              <li key={choice.label}>
                <button
                  type="button"
                  onClick={() => onChoose(task, choice)}
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 border-t-3 border-line text-left font-pixel text-[21px]"
                >
                  {choice.label}
                  {choice.at && <span className="text-[19px] text-dim">{clock(choice.at)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
