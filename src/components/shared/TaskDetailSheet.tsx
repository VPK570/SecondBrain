"use client";

import { Sheet } from "@/components/retro";
import { TaskForm } from "@/components/tasks/TaskForm";
import type { Task } from "@/lib/queries";

export interface TaskDetailSheetProps {
  /** The live row, such as `tasks.find((t) => t.id === openId) ?? null`. The sheet is open while it isn't null. */
  task: Task | null;
  onClose: () => void;
}

/** One task: look at it, change it, finish it or delete it. Keep it mounted, so it can slide away. */
export function TaskDetailSheet({ task, onClose }: TaskDetailSheetProps) {
  return (
    <Sheet open={task !== null} onClose={onClose} title="Task">
      {/* Sheet keeps showing the last task while it slides away. */}
      {task && <TaskForm key={task.id} task={task} onClose={onClose} />}
    </Sheet>
  );
}
