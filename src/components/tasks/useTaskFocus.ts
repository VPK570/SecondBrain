"use client";

import { useCallback, useEffect, useRef } from "react";
import { runningFocus, startFocus, stopFocus, useFocusSessions } from "@/lib/focus";
import type { Task } from "@/lib/queries";
import { finishTask } from "@/lib/taskActions";

/** The focus timer and finishing tasks. Finishing the task that is being timed stops its timer. */
export function useTaskFocus(userId: string) {
  const { sessions } = useFocusSessions(userId);
  const running = runningFocus(sessions);
  const latest = useRef(running);
  useEffect(() => {
    latest.current = running;
  });

  const finish = useCallback(
    async (task: Task) => {
      const done = await finishTask(userId, task);
      const timer = latest.current;
      if (done && timer?.task_id === task.id) void stopFocus(userId, timer);
      return done;
    },
    [userId]
  );
  const start = useCallback((task: Pick<Task, "id" | "title">) => startFocus(userId, task), [userId]);
  const stop = useCallback(async () => {
    if (latest.current) await stopFocus(userId, latest.current);
  }, [userId]);

  return { running, finish, start, stop };
}
