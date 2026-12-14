"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, Inbox, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useTasks, useInboxItems, type Task } from "@/lib/queries";
import { useHabits, useHabitLogs, type Habit, type HabitLog } from "@/lib/habitQueries";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";

interface TodayClientProps {
  userId: string;
  userName: string;
  initialTasks: Task[];
  initialHabits: Habit[];
  initialLogs: HabitLog[];
}

function localDateStr(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function TodayClient({
  userId,
  userName,
  initialTasks,
  initialHabits,
  initialLogs,
}: TodayClientProps) {
  const supabase = createClient();
  const { tasks, mutate } = useTasks(userId, initialTasks);
  const { habits, mutate: mutateHabits } = useHabits(userId, initialHabits);
  const { logs, mutate: mutateLogs } = useHabitLogs(userId, initialLogs);
  const { items } = useInboxItems(userId);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const today = localDateStr();
  const inboxCount = items.filter((item) => item.state === "inbox").length;

  const focusTasks = useMemo(() => {
    const activeToday = tasks.filter(
      (task) =>
        task.status !== "done" &&
        (task.due_date?.startsWith(today) || task.scheduled_for?.startsWith(today))
    );
    const doneToday = tasks.filter(
      (task) =>
        task.status === "done" &&
        task.completed_at?.startsWith(today)
    );
    if (activeToday.length > 0) return [...activeToday, ...doneToday].slice(0, 4);
    return tasks.filter((task) => task.status !== "done").slice(0, 3);
  }, [tasks, today]);

  const todayLogs = useMemo(
    () => logs.filter((log) => log.logged_date === today),
    [logs, today]
  );

  const habitDone = (habit: Habit) => {
    const log = todayLogs.find((entry) => entry.habit_id === habit.id);
    return (log?.count ?? 0) >= habit.target_count;
  };

  async function toggleTask(task: Task) {
    const newStatus = task.status === "done" ? "todo" : "done";
    const { error } = await supabase
      .from("tasks")
      .update({
        status: newStatus,
        completed_at: newStatus === "done" ? new Date().toISOString() : null,
      })
      .eq("id", task.id);
    if (!error) {
      await mutate();
      if (task.due_date) {
        fetch("/api/google-calendar/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taskId: task.id,
            title: task.title,
            dueDate: task.due_date,
            status: newStatus,
            eventId: task.google_calendar_event_id,
          }),
        }).catch(() => {});
      }
    }
  }

  async function toggleHabit(habit: Habit) {
    const log = todayLogs.find((entry) => entry.habit_id === habit.id);
    if (log) {
      await supabase.from("habit_logs").delete().eq("id", log.id);
    } else {
      await supabase.from("habit_logs").upsert(
        {
          habit_id: habit.id,
          user_id: userId,
          logged_date: today,
          count: habit.target_count,
        },
        { onConflict: "habit_id,logged_date" }
      );
    }
    await Promise.all([mutateLogs(), mutateHabits()]);
  }

  async function updateTask(field: string, value: unknown) {
    if (!selectedTask) return;
    const { error } = await supabase
      .from("tasks")
      .update({ [field]: value })
      .eq("id", selectedTask.id);
    if (!error) {
      setSelectedTask((prev) => (prev ? { ...prev, [field]: value } : null));
      await mutate();
    }
  }

  async function deleteTask() {
    if (!selectedTask) return;
    await supabase.from("tasks").delete().eq("id", selectedTask.id);
    setSelectedTask(null);
    await mutate();
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[720px] flex-col gap-lg px-gutter pb-lg pt-md md:px-margin-desktop">
      <section className="flex items-center justify-between pt-1">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="text-label-sm font-label-sm uppercase tracking-wider text-on-surface-variant">
              {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
            </span>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" title="Sync active" />
          </div>
          <h1 className="font-headline-md text-headline-md font-semibold tracking-tight text-on-surface">
            {greeting()}, {userName}
          </h1>
        </div>
        <Link
          href="/more"
          aria-label="Open profile details"
          className="relative flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-high font-headline-sm text-headline-sm font-semibold text-primary ring-2 ring-primary/20 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-primary"
        >
          {userName.charAt(0).toUpperCase()}
          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-primary ring-2 ring-surface" />
        </Link>
      </section>

      <section className="flex flex-col gap-sm">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            Your Focus
          </h2>
          <Link href="/tasks" className="font-label-md text-label-md text-on-surface-variant hover:text-primary">
            All tasks
          </Link>
        </div>

        {focusTasks.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl bg-surface-container p-md text-on-surface-variant">
            <Sparkles className="h-5 w-5 text-primary" />
            <p className="font-body-md text-body-md">Nothing due today. Enjoy the space.</p>
          </div>
        ) : (
          focusTasks.map((task) => {
            const done = task.status === "done";
            const project = Array.isArray(task.projects)
              ? task.projects[0]?.title
              : task.projects?.title;
            return (
              <div
                key={task.id}
                className={`flex cursor-pointer items-start gap-sm rounded-xl p-md shadow-sm transition-all active:scale-[0.99] ${
                  done ? "bg-surface-container-low opacity-85" : "bg-surface-container"
                }`}
                onClick={() => setSelectedTask(task)}
              >
                <button
                  type="button"
                  aria-label={`${done ? "Reopen" : "Complete"} ${task.title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleTask(task);
                  }}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    done ? "bg-primary-container" : "bg-surface-container-highest hover:bg-primary-container/40"
                  }`}
                >
                  <Check
                    className={`h-4 w-4 ${done ? "text-on-primary-container" : "text-transparent"}`}
                  />
                </button>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate font-body-md text-body-md font-medium ${
                        done ? "text-outline line-through" : "text-on-surface"
                      }`}
                    >
                      {task.title}
                    </span>
                    {done ? (
                      <span className="shrink-0 rounded-full bg-surface-container px-2 py-0.5 font-label-sm text-label-sm font-medium text-primary">
                        Done
                      </span>
                    ) : task.priority ? (
                      <span className="shrink-0 rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-primary">
                        {task.priority === "high" ? "Priority 1" : task.priority === "medium" ? "Priority 2" : "Priority 3"}
                      </span>
                    ) : null}
                  </div>
                  <div className={`mt-1.5 flex flex-wrap items-center gap-2 font-label-sm text-label-sm ${done ? "text-outline" : "text-on-surface-variant"}`}>
                    {project && (
                      <span className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                        {project}
                      </span>
                    )}
                    {task.estimated_minutes ? (
                      <>
                        {project && <span>•</span>}
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {task.estimated_minutes}m
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      <section className="flex flex-col gap-sm">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            Daily Rhythm
          </h2>
          <Link href="/habits" className="font-label-md text-label-md text-on-surface-variant hover:text-primary">
            Manage
          </Link>
        </div>

        {habits.length === 0 ? (
          <Link
            href="/habits"
            className="flex items-center justify-between rounded-xl bg-surface-container p-3 text-on-surface-variant"
          >
            <span className="font-body-md text-body-md">Add a habit to build your rhythm.</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {habits.slice(0, 3).map((habit) => {
              const done = habitDone(habit);
              return (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => toggleHabit(habit)}
                  className="flex items-center justify-between rounded-xl bg-surface-container p-3 text-left shadow-sm transition-colors hover:bg-surface-container-high"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        done
                          ? "bg-primary-container/20 text-primary"
                          : "bg-surface-container-high text-on-surface-variant"
                      }`}
                    >
                      <span className="text-sm">{habit.icon || "✓"}</span>
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-body-md text-body-md font-medium text-on-surface">
                        {habit.name}
                      </span>
                      <span className="font-label-sm text-label-sm text-on-surface-variant">
                        {habit.target_count > 1 ? `${habit.target_count}× ${habit.frequency}` : habit.frequency}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 font-label-sm text-label-sm font-semibold ${
                      done
                        ? "bg-primary-container text-on-primary-container"
                        : "bg-surface-container-high text-on-surface-variant"
                    }`}
                  >
                    {done ? "Done" : "Mark"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="relative overflow-hidden rounded-xl bg-surface-container p-md shadow-sm">
        <div className="flex items-start justify-between gap-sm">
          <div className="flex min-w-0 items-start gap-sm">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
              <Inbox className="h-5 w-5" />
            </div>
            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-2">
                <h3 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                  Inbox to Process
                </h3>
                <span className="rounded-full bg-secondary px-1.5 py-0.5 font-label-sm text-label-sm font-bold text-on-secondary">
                  {inboxCount}
                </span>
              </div>
              <p className="mt-1 font-body-md text-body-md text-on-surface-variant">
                {inboxCount === 0
                  ? "Your inbox is clear."
                  : `${inboxCount} quick capture${inboxCount === 1 ? "" : "s"} waiting for clarity.`}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-md flex items-center justify-between pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 font-label-md text-label-md font-semibold text-on-primary-container transition-all hover:bg-primary active:scale-95"
          >
            Process Inbox
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {selectedTask && (
        <TaskDetailSheet
          open={true}
          onClose={() => setSelectedTask(null)}
          task={selectedTask}
          projectName={
            Array.isArray(selectedTask.projects)
              ? selectedTask.projects[0]?.title
              : selectedTask.projects?.title
          }
          onUpdate={updateTask}
          onDelete={deleteTask}
        />
      )}
    </div>
  );
}
