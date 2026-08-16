"use client";

import { ListChecks, Layers, RefreshCw, FileEdit, ChevronDown, Sparkles } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { StreamItem } from "@/components/shared/StreamItem";

interface DashboardClientProps {
  tasksCount: number;
  projectsCount: number;
  inboxDumps: { id: string; raw_text: string; created_at: string }[];
  weeklyData: number[];
}

export function DashboardClient({ tasksCount, projectsCount, inboxDumps, weeklyData }: DashboardClientProps) {
  const dayLabels = ["M", "T", "W", "T", "F", "S", "S"];
  const maxCount = Math.max(...weeklyData, 1);
  const today = new Date().getDay();
  const todayIndex = today === 0 ? 6 : today - 1;

  function timeAgo(dateStr: string) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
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
            Here is your cognitive landscape for today.
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-xs font-mono text-mono text-muted-foreground bg-surface-container-low px-sm py-xs border border-outline-variant rounded">
          <span className="w-2 h-2 rounded-full bg-primary-container inline-block mr-xs" />
          System Sync: Active
        </div>
      </div>

      {/* Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
        {/* Left Column */}
        <div className="lg:col-span-8 flex flex-col gap-gutter">
          {/* Stats Bento */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter">
            <StatCard icon={ListChecks} value={tasksCount.toString()} label="Tasks to Review" badge={tasksCount > 0 ? "Pending" : undefined} />
            <StatCard icon={Layers} value={projectsCount.toString()} label="Active Projects" />
            <StatCard icon={RefreshCw} value="100%" label="Sync Status" showSync />
          </div>

          {/* Weekly Density */}
          <div className="surface-1 rounded-lg p-md flex flex-col">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium">
                Weekly Density
              </h3>
              <span className="font-label-md text-label-md text-muted-foreground">
                Tasks completed
              </span>
            </div>
            <div className="grid grid-cols-7 gap-xs h-32 items-end pb-sm">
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
        </div>

        {/* Right Column - Stream */}
        <div className="lg:col-span-4 flex flex-col">
          <div className="surface-1 rounded-lg flex flex-col h-full max-h-[600px] overflow-hidden">
            <div className="p-md border-b border-outline-variant flex items-center justify-between bg-surface-container-low shrink-0">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium flex items-center gap-sm">
                <Sparkles className="w-5 h-5 text-primary-container" />
                Stream
              </h3>
              <span className="font-label-md text-label-md text-muted-foreground bg-surface-container-high px-xs py-[2px] rounded">
                AI Sorted
              </span>
            </div>
            <div className="overflow-y-auto flex-1 p-sm flex flex-col gap-sm">
              {inboxDumps.length === 0 ? (
                <p className="text-center text-muted-foreground py-lg font-body-md text-body-md">
                  No brain dumps yet. Start capturing ideas.
                </p>
              ) : (
                inboxDumps.map((dump) => (
                  <StreamItem
                    key={dump.id}
                    icon={FileEdit}
                    source="Brain Dump"
                    time={timeAgo(dump.created_at)}
                    title={dump.raw_text.slice(0, 80)}
                  />
                ))
              )}
            </div>
            <div className="p-xs border-t border-outline-variant bg-surface-container-lowest shrink-0">
              <button className="w-full py-xs flex items-center justify-center gap-xs text-muted-foreground hover:text-foreground transition-colors font-label-md text-label-md">
                <ChevronDown className="w-4 h-4" />
                View All
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
