"use client";

import { useMemo, useRef } from "react";
import type { Task } from "@/lib/queries";
import { moveTask, updateTask } from "@/lib/taskActions";
import { isDone } from "@/lib/taskList";
import { planDay, plannedMessage, quickDays } from "@/lib/taskWhen";
import type { TaskRowActions } from "./TaskRow";
import { useTaskFocus } from "./useTaskFocus";

/** What a TaskRow does when it is ticked, swiped, opened or picked. The result never changes, so rows don't redraw. */
export function useTaskRowActions(userId: string, open: (id: string) => void, select: (id: string) => void): TaskRowActions {
  const { finish } = useTaskFocus(userId);
  const latest = useRef({ finish, open, select });
  latest.current = { finish, open, select };
  return useMemo(
    () => ({
      toggle: (task: Task) => {
        if (isDone(task)) void updateTask(userId, task, { status: "todo" });
        else void latest.current.finish(task);
      },
      tomorrow: (task: Task) => {
        const patch = planDay(task, quickDays()[1].day);
        void moveTask(userId, task, patch, plannedMessage(task, patch));
      },
      open: (task: Task) => latest.current.open(task.id),
      select: (task: Task) => latest.current.select(task.id),
    }),
    [userId]
  );
}
