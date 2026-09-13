"use client";

import { useMemo } from "react";
import { Clock, Calendar, CircleCheck, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isOverdue } from "@/lib/isOverdue";
import { StatusChip } from "@/components/shared/StatusChip";
import { OverdueDot } from "@/components/shared/OverdueDot";
import { useTasks, type Task } from "@/lib/queries";

interface TodayClientProps {
  userId: string;
  initialTasks: Task[];
}

export function TodayClient({ userId, initialTasks }: TodayClientProps) {
  const { tasks, mutate } = useTasks(userId, initialTasks);
  const supabase = createClient();

  const taskList = useMemo(() => {
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
    const dueToday = tasks.filter((t) => t.due_date && t.due_date.startsWith(todayStr));
    return dueToday.length > 0 ? dueToday : tasks;
  }, [tasks]);

  const completedCount = taskList.filter((t) => t.status === "done").length;

  async function toggleTask(id: string, currentStatus: string) {
    const newStatus = currentStatus === "done" ? "todo" : "done";
    const task = taskList.find((t) => t.id === id);
    const { error } = await supabase.from("tasks").update({ status: newStatus }).eq("id", id);
    if (!error) {
      await mutate();
      // ponytail: fire-and-forget sync — don't block UI on calendar
      if (task?.due_date) {
        fetch("/api/google-calendar/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taskId: id,
            title: task.title,
            dueDate: task.due_date,
            status: newStatus,
            eventId: task.google_calendar_event_id,
          }),
        }).catch(() => {});
      }
    }
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            Today
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground flex items-center gap-sm">
            <Calendar className="w-4 h-4" />
            {new Date().toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>
        <div className="flex items-center gap-sm font-mono text-mono text-muted-foreground bg-surface-container-low px-sm py-xs border border-outline-variant rounded">
          <Clock className="w-4 h-4 text-primary-container" />
          <span>{taskList.length} tasks today</span>
        </div>
      </div>

      {/* Tasks */}
      {taskList.length === 0 ? (
        <div className="surface-1 rounded-lg p-lg text-center">
          <p className="text-muted-foreground font-body-md text-body-md">
            No tasks due today. Enjoy your free time.
          </p>
        </div>
      ) : (
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
            <h3 className="font-headline-md text-headline-md text-foreground font-medium">
              Tasks
            </h3>
            <span className="font-label-md text-label-md text-muted-foreground">
              {completedCount}/{taskList.length}
            </span>
          </div>
          <div className="p-sm flex flex-col gap-xs">
            {taskList.map((task) => (
              <div
                key={task.id}
                className="flex items-center gap-sm p-sm rounded hover:bg-surface-container-high transition-colors cursor-pointer group"
                onClick={() => toggleTask(task.id, task.status)}
              >
                <CircleCheck
                  className={`w-5 h-5 shrink-0 ${
                    task.status === "done"
                      ? "text-primary fill-primary/20"
                      : "text-outline-variant hover:text-primary"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-xs">
                    {isOverdue(task.due_date, task.status) && <OverdueDot />}
                    <p
                      className={`font-body-md text-body-md ${
                        task.status === "done"
                          ? "text-muted-foreground line-through"
                          : isOverdue(task.due_date, task.status)
                          ? "text-destructive"
                          : "text-foreground"
                      }`}
                    >
                      {task.title}
                    </p>
                  </div>
                  <p className="font-label-md text-label-md text-muted-foreground flex items-center gap-xs">
                    {Array.isArray(task.projects) ? task.projects[0]?.title ?? "No project" : task.projects?.title ?? "No project"}
                    <StatusChip status={task.status as "todo" | "in_progress" | "done"} />
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
