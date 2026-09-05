"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Layers,
  Clock,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDue } from "@/lib/formatDue";
import { isOverdue } from "@/lib/isOverdue";
import { groupByDay } from "@/lib/groupByDay";
import { getProjectName } from "@/lib/getProjectName";
import { OverdueDot } from "@/components/shared/OverdueDot";
import { StreamItem } from "@/components/shared/StreamItem";
import { timeAgo } from "@/lib/timeAgo";
import { FileEdit, GraduationCap, BookOpen } from "lucide-react";
import { useTasks, useProjects, useInboxDumps, useAssessments, useAssignments, type Task } from "@/lib/queries";
import { buildDashboardViews } from "@/lib/dashboardViews";

interface DashboardClientProps {
  userId: string;
  initialTasks: Task[];
  initialProjects: { id: string; title: string; status: string }[];
  initialInboxDumps: { id: string; raw_text: string; created_at: string }[];
  initialAssessments: { id: string; subject_id: string; title: string; type: string; date: string; max_marks: number | null; obtained_marks: number | null; notes: string | null; created_at?: string }[];
  initialAssignments: { id: string; subject_id: string; title: string; due_date: string; status: string; priority: string; created_at?: string }[];
}

export function DashboardClient({
  userId,
  initialTasks,
  initialProjects,
  initialInboxDumps,
  initialAssessments,
  initialAssignments,
}: DashboardClientProps) {
  const { tasks } = useTasks(userId, initialTasks);
  const { projects } = useProjects(userId, initialProjects);
  const { inboxDumps } = useInboxDumps(userId, initialInboxDumps);
  const { assessments } = useAssessments(userId, initialAssessments);
  const { assignments } = useAssignments(userId, initialAssignments);
  const supabase = createClient();

  const { overdue, today, upcoming, doneTodayCount, weeklyData, overdueCount } = useMemo(
    () => buildDashboardViews(tasks),
    [tasks]
  );
  const todayCount = today.length;
  const projectsCount = projects.filter((p) => p.status === "active").length;

  const dayLabels = ["M", "T", "W", "T", "F", "S", "S"];
  const maxCount = Math.max(...weeklyData, 1);
  const todayDow = new Date().getDay();
  const todayIndex = todayDow === 0 ? 6 : todayDow - 1;

  const upcomingGroups = groupByDay(upcoming);

  async function toggleDone(id: string, currentStatus: string) {
    const newStatus = currentStatus === "done" ? "todo" : "done";
    const { error } = await supabase.from("tasks").update({ status: newStatus }).eq("id", id);
    if (error) return;
    // realtime will sync the cache; no local state needed
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-end justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            Good Morning.
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            {overdueCount > 0
              ? `${overdueCount} overdue task${overdueCount !== 1 ? "s" : ""} need attention`
              : todayCount > 0
              ? `${todayCount} task${todayCount !== 1 ? "s" : ""} on your plate today`
              : "Nothing due today. Enjoy the calm."}
          </p>
        </div>
        <div className="hidden sm:block font-label-md text-label-md text-muted-foreground bg-surface-container-low px-sm py-xs border border-outline-variant rounded">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter mb-lg">
        <Link
          href="/tasks"
          className={`surface-1 rounded-lg p-md card-hover transition-all duration-200 ${
            overdueCount > 0 ? "border-destructive/30" : ""
          }`}
        >
          <div className="flex items-center justify-between mb-sm">
            <AlertTriangle className={`w-5 h-5 ${overdueCount > 0 ? "text-destructive" : "text-muted-foreground"}`} />
            {overdueCount > 0 && (
              <span className="bg-destructive/10 text-destructive px-xs py-[2px] rounded font-label-md text-[10px]">
                Urgent
              </span>
            )}
          </div>
          <span className={`font-headline-lg text-headline-lg font-semibold tracking-tight ${overdueCount > 0 ? "text-destructive" : "text-foreground"}`}>
            {overdueCount}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">Overdue</span>
        </Link>

        <Link href="/today" className="surface-1 rounded-lg p-md card-hover transition-all duration-200">
          <div className="flex items-center justify-between mb-sm">
            <Calendar className="w-5 h-5 text-muted-foreground" />
          </div>
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold tracking-tight">
            {todayCount}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">Due Today</span>
        </Link>

        <div className="surface-1 rounded-lg p-md transition-all duration-200">
          <div className="flex items-center justify-between mb-sm">
            <CheckCircle2 className="w-5 h-5 text-primary-container" />
          </div>
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold tracking-tight">
            {doneTodayCount}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">Done Today</span>
        </div>

        <Link href="/projects" className="surface-1 rounded-lg p-md card-hover transition-all duration-200">
          <div className="flex items-center justify-between mb-sm">
            <Layers className="w-5 h-5 text-muted-foreground" />
          </div>
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold tracking-tight">
            {projectsCount}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">Projects</span>
        </Link>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
        {/* Left Column — Task Lists */}
        <div className="lg:col-span-8 flex flex-col gap-gutter">
          {/* Overdue Section */}
          {overdueCount > 0 && (
            <div className="surface-1 rounded-lg overflow-hidden border-destructive/20">
              <div className="px-md py-sm border-b border-outline-variant bg-destructive/5 flex items-center justify-between">
                <h3 className="font-headline-md text-headline-md text-foreground font-medium flex items-center gap-sm">
                  <AlertTriangle className="w-4 h-4 text-destructive" />
                  Overdue
                </h3>
                <span className="font-label-md text-label-md text-destructive">
                  {overdueCount} task{overdueCount !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="divide-y divide-outline-variant/50">
                {overdue.map((task) => {
                  const due = formatDue(task.due_date);
                  const project = getProjectName(task, null);
                  return (
                    <Link
                      key={task.id}
                      href={`/tasks`}
                      className="flex items-center gap-sm px-md py-sm hover:bg-surface-container-high transition-colors"
                    >
                      <OverdueDot />
                      <div className="flex-1 min-w-0">
                        <p className="font-body-md text-body-md text-foreground truncate">{task.title}</p>
                        {project && (
                          <p className="font-label-md text-label-md text-muted-foreground truncate">{project}</p>
                        )}
                      </div>
                      <span className="font-label-md text-label-md text-destructive whitespace-nowrap">
                        {due.text}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Today Section */}
          <div className="surface-1 rounded-lg overflow-hidden">
            <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium flex items-center gap-sm">
                <Calendar className="w-4 h-4 text-primary-container" />
                Today
              </h3>
              <span className="font-label-md text-label-md text-muted-foreground">
                {today.filter((t) => t.status === "done").length}/{today.length}
              </span>
            </div>
            {today.length === 0 ? (
              <div className="px-md py-lg text-center">
                <p className="text-muted-foreground font-body-md text-body-md">
                  No tasks due today.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/50">
                {today.map((task) => {
                  const project = getProjectName(task, null);
                  return (
                    <div
                      key={task.id}
                      className="flex items-center gap-sm px-md py-sm hover:bg-surface-container-high transition-colors cursor-pointer group"
                      onClick={() => toggleDone(task.id, task.status)}
                    >
                      <div
                        className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center transition-colors ${
                          task.status === "done"
                            ? "bg-primary-container border-primary-container"
                            : "border-outline-variant group-hover:border-primary-container"
                        }`}
                      >
                        {task.status === "done" && (
                          <CheckCircle2 className="w-3 h-3 text-on-primary-container" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p
                          className={`font-body-md text-body-md truncate ${
                            task.status === "done"
                              ? "text-muted-foreground line-through"
                              : "text-foreground"
                          }`}
                        >
                          {task.title}
                        </p>
                      </div>
                      {project && (
                        <span className="font-label-md text-label-md text-muted-foreground bg-surface-container-high px-xs py-[2px] rounded truncate max-w-[120px] hidden sm:block">
                          {project}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column — Upcoming + Chart */}
        <div className="lg:col-span-4 flex flex-col gap-gutter">
          {/* Assessments + Assignments side by side */}
          <div className="grid grid-cols-2 gap-gutter">
            {/* Assessments */}
            <div className="surface-1 rounded-lg flex flex-col overflow-hidden">
              <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-headline-md text-headline-md text-foreground font-medium flex items-center gap-xs">
                  <GraduationCap className="w-4 h-4 text-primary-container" />
                  Assessments
                </h3>
              </div>
              <div className="overflow-y-auto max-h-[200px] p-sm flex flex-col gap-xs">
                {assessments.length === 0 ? (
                  <p className="text-muted-foreground font-body-md text-body-md text-xs text-center py-sm">None</p>
                ) : (
                  assessments.map((a) => (
                    <StreamItem
                      key={a.id}
                      icon={GraduationCap}
                      iconColor="text-primary-container"
                      iconBg="bg-primary-container/10"
                      source={a.type}
                      time={a.date}
                      title={a.title}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Assignments */}
            <div className="surface-1 rounded-lg flex flex-col overflow-hidden">
              <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-headline-md text-headline-md text-foreground font-medium flex items-center gap-xs">
                  <BookOpen className="w-4 h-4 text-tertiary" />
                  Assignments
                </h3>
              </div>
              <div className="overflow-y-auto max-h-[200px] p-sm flex flex-col gap-xs">
                {assignments.length === 0 ? (
                  <p className="text-muted-foreground font-body-md text-body-md text-xs text-center py-sm">None</p>
                ) : (
                  assignments.map((a) => (
                    <StreamItem
                      key={a.id}
                      icon={BookOpen}
                      iconColor="text-tertiary"
                      iconBg="bg-tertiary/10"
                      source={a.status}
                      time={a.due_date}
                      title={a.title}
                      badge={a.priority !== "none" ? a.priority : undefined}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Upcoming */}
          <div className="surface-1 rounded-lg overflow-hidden">
            <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium flex items-center gap-sm">
                <Clock className="w-4 h-4 text-muted-foreground" />
                Upcoming
              </h3>
              <Link href="/tasks" className="font-label-md text-label-md text-primary-container hover:underline flex items-center gap-xs">
                All <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {upcomingGroups.length === 0 ? (
              <div className="px-md py-lg text-center">
                <p className="text-muted-foreground font-body-md text-body-md text-sm">
                  Nothing coming up this week.
                </p>
              </div>
            ) : (
              <div className="p-sm flex flex-col gap-md">
                {upcomingGroups.map((group) => (
                  <div key={group.label}>
                    <div className="flex items-center gap-xs px-xs mb-xs">
                      <h4 className="font-label-md text-label-md text-muted-foreground">
                        {group.label}
                      </h4>
                      <span className="font-mono text-mono text-muted-foreground text-[10px] bg-surface-container-high px-xs py-[1px] rounded">
                        {group.tasks.length}
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs ml-xs border-l border-outline-variant pl-sm">
                      {group.tasks.slice(0, 3).map((task) => {
                        const overdue = isOverdue(task.due_date, task.status);
                        return (
                          <Link
                            key={task.id}
                            href="/tasks"
                            className="flex items-center gap-xs py-xs text-body-md text-foreground hover:text-primary transition-colors"
                          >
                            {overdue && <OverdueDot />}
                            <span className="truncate">{task.title}</span>
                          </Link>
                        );
                      })}
                      {group.tasks.length > 3 && (
                        <span className="font-label-md text-label-md text-muted-foreground">
                          +{group.tasks.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Weekly Chart */}
          <div className="surface-1 rounded-lg p-md flex flex-col">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium">
                Weekly Density
              </h3>
              <span className="font-label-md text-label-md text-muted-foreground">
                Tasks completed
              </span>
            </div>
            <div className="grid grid-cols-7 gap-xs h-24 items-end pb-xs">
              {weeklyData.map((count, i) => {
                const height = maxCount > 0 ? `${(count / maxCount) * 100}%` : "0%";
                const isToday = i === todayIndex;
                const isWeekend = i >= 5;
                return (
                  <div key={i} className="flex flex-col items-center gap-xs w-full group cursor-pointer">
                    <span className="font-mono text-mono text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                      {count}
                    </span>
                    <div
                      className={`w-full rounded-sm transition-all group-hover:brightness-125 ${
                        isToday
                          ? "bg-primary-container shadow-[0_0_15px_rgba(138,154,91,0.2)]"
                          : isWeekend
                          ? "bg-surface-container-low border border-surface-container-high"
                          : "bg-surface-container-high"
                      }`}
                      style={{ height }}
                    />
                    <span
                      className={`font-label-md text-label-md transition-colors ${
                        isToday
                          ? "text-primary font-bold"
                          : isWeekend
                          ? "text-muted-foreground/50 group-hover:text-foreground"
                          : "text-muted-foreground group-hover:text-foreground"
                      }`}
                    >
                      {dayLabels[i]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Brain Dumps */}
          {inboxDumps.length > 0 && (
            <div className="surface-1 rounded-lg flex flex-col overflow-hidden">
              <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-headline-md text-headline-md text-foreground font-medium">
                  Stream
                </h3>
                <span className="font-label-md text-label-md text-muted-foreground bg-surface-container-high px-xs py-[2px] rounded">
                  AI Sorted
                </span>
              </div>
              <div className="overflow-y-auto max-h-[200px] p-sm flex flex-col gap-xs">
                {inboxDumps.map((dump) => (
                  <StreamItem
                    key={dump.id}
                    icon={FileEdit}
                    source="Brain Dump"
                    time={timeAgo(dump.created_at)}
                    title={dump.raw_text.slice(0, 60)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
