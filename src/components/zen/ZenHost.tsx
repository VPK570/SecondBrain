"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useCalendarEvents } from "@/lib/calendarClient";
import { dayKey } from "@/lib/dates";
import { runningFocus, stopFocus, useFocusSessions } from "@/lib/focus";
import { focusPlan, GLANCE_DAYS } from "@/lib/glance";
import { useTasks } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { finishTask, updateTask } from "@/lib/taskActions";
import { clock } from "@/lib/taskWhen";
import { buildDay, nowNext } from "@/lib/timeline";
import { useNow } from "@/lib/useNow";
import { closeZen, getZen, subscribeZen } from "@/lib/zen";
import { Zen } from "./Zen";

/** Shows the focus page over whatever page is open. It loads nothing until then. */
export function ZenHost() {
  const zen = useSyncExternalStore(subscribeZen, getZen, () => null);
  return zen && <OpenZen taskId={zen.taskId} />;
}

function OpenZen({ taskId }: { taskId: string | null }) {
  const { id: userId } = useUser();
  const now = useNow();
  const { sessions } = useFocusSessions(userId);
  const { rows: tasks } = useTasks(userId);
  const { events } = useCalendarEvents(dayKey(now), GLANCE_DAYS);
  const running = runningFocus(sessions);
  const timer = running && running.task_id === taskId ? running : null;

  // It opens a moment before the timer is there. Once that has been seen, no timer means it
  // was stopped, here or on another device.
  const seen = useRef(false);
  useEffect(() => {
    if (timer) seen.current = true;
    else if (seen.current) closeZen();
  }, [timer]);

  const day = useMemo(() => buildDay({ now, tasks, events }), [now, tasks, events]);
  if (!timer) return null;

  const task = tasks.find((row) => row.id === taskId && row.status !== "done") ?? null;
  const since = new Date(timer.started_at).getTime();
  const slot = day.upNext.concat(day.overdue).find((item) => item.source === "task" && item.task.id === taskId);
  const { next } = nowNext(day.upNext.filter((item) => item !== slot), now.getTime());

  function finish() {
    if (!task) return;
    void stopFocus(userId, timer!);
    void finishTask(userId, task);
  }

  return (
    <Zen
      title={task?.title ?? timer.title}
      since={since}
      plan={focusPlan(task, slot && slot.start !== null && slot.start <= now.getTime() ? slot.end : null, since)}
      steps={task?.checklist ?? []}
      next={next && `${next.title} is at ${clock(new Date(next.start!))}`}
      onDone={task ? finish : undefined}
      onStop={() => void stopFocus(userId, timer)}
      onLeave={closeZen}
      onSteps={(checklist) => task && void updateTask(userId, task, { checklist })}
    />
  );
}
