"use client";

import { useMemo } from "react";
import { useTasks, useProjects, useInboxItems, type InboxItem } from "@/lib/queries";
import { buildWeeklyDayCounts } from "@/lib/weeklyCounts";

interface AnalyticsClientProps {
  userId: string;
  initialTasks: { id: string; status: string; created_at: string }[];
  initialProjects: { id: string }[];
  initialInbox: InboxItem[];
}

export function AnalyticsClient({ userId, initialTasks, initialProjects, initialInbox }: AnalyticsClientProps) {
  const { tasks } = useTasks(userId, initialTasks as never);
  const { projects } = useProjects(userId, initialProjects as never);
  const { items } = useInboxItems(userId, initialInbox);

  const { completedCount, activeCount, weeklyCompleted, weeklyActive } = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
    monday.setHours(0, 0, 0, 0);
    const mondayISO = monday.toISOString();

    const done = tasks.filter((t) => t.status === "done");
    const active = tasks.filter((t) => t.status !== "done");
    const doneThisWeek = done.filter((t) => t.created_at && t.created_at >= mondayISO);
    const activeThisWeek = active.filter((t) => t.created_at && t.created_at >= mondayISO);

    return {
      completedCount: done.length,
      activeCount: active.length,
      weeklyCompleted: buildWeeklyDayCounts(doneThisWeek),
      weeklyActive: buildWeeklyDayCounts(activeThisWeek),
    };
  }, [tasks]);

  const projectsCount = projects.length;
  const inboxCount = items.filter((item) => item.state === "inbox").length;

  const stats = [
    { label: "Tasks Completed", value: completedCount.toString() },
    { label: "Active Tasks", value: activeCount.toString() },
    { label: "Projects", value: projectsCount.toString() },
    { label: "Inbox Items", value: inboxCount.toString() },
  ];

  const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const maxCompleted = Math.max(...weeklyCompleted, 1);
  const maxActive = Math.max(...weeklyActive, 1);

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="mb-lg">
        <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
          Analytics
        </h2>
        <p className="font-body-md text-body-md text-muted-foreground">
          Deep work insights and productivity patterns.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter mb-lg">
        {stats.map((stat) => (
          <div key={stat.label} className="surface-1 rounded-lg p-md">
            <p className="font-label-md text-label-md text-muted-foreground mb-sm">
              {stat.label}
            </p>
            <p className="font-headline-lg text-headline-lg text-foreground font-semibold">
              {stat.value}
            </p>
            <p className="font-mono text-mono text-[11px] mt-xs text-muted-foreground">
              This week
            </p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
        {/* Tasks Completed per Day */}
        <div className="surface-1 rounded-lg p-md">
          <h3 className="font-headline-md text-headline-md text-foreground font-medium mb-md">
            Tasks Completed
          </h3>
          <div className="flex items-end gap-xs h-48">
            {weeklyCompleted.map((count, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-xs">
                <span className="font-mono text-mono text-[10px] text-muted-foreground">
                  {count}
                </span>
                <div
                  className="w-full bg-primary-container rounded-t-sm transition-all hover:brightness-110"
                  style={{ height: `${(count / maxCompleted) * 100}%` }}
                />
                <span className="font-label-md text-label-md text-muted-foreground">
                  {dayLabels[i]}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Active Tasks per Day */}
        <div className="surface-1 rounded-lg p-md">
          <h3 className="font-headline-md text-headline-md text-foreground font-medium mb-md">
            Active Tasks
          </h3>
          <div className="flex items-end gap-xs h-48">
            {weeklyActive.map((count, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-xs">
                <span className="font-mono text-mono text-[10px] text-muted-foreground">
                  {count}
                </span>
                <div
                  className="w-full bg-primary/30 rounded-t-sm border border-primary/50 transition-all hover:brightness-110"
                  style={{ height: `${(count / maxActive) * 100}%` }}
                />
                <span className="font-label-md text-label-md text-muted-foreground">
                  {dayLabels[i]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
