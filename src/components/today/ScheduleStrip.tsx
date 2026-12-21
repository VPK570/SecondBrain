"use client";

import { useMemo } from "react";
import { CalendarClock, ExternalLink } from "lucide-react";
import { useCalendarEvents } from "@/lib/calendarClient";
import { buildSchedule, formatTime, type ScheduleTask } from "@/lib/schedule";

interface ScheduleStripProps<T extends ScheduleTask> {
  day: string;
  tasks: T[];
  onOpenTask: (task: T) => void;
}

/** Today's calendar events and timed tasks, in time order. Hidden when empty. */
export function ScheduleStrip<T extends ScheduleTask>({ day, tasks, onOpenTask }: ScheduleStripProps<T>) {
  const { events, failed } = useCalendarEvents(day);
  const items = useMemo(() => buildSchedule(events, tasks, day), [events, tasks, day]);

  if (items.length === 0 && !failed) return null;

  return (
    <section className="flex flex-col gap-sm" aria-label="Today's schedule">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">Schedule</h2>
        {failed && (
          <span className="font-label-sm text-label-sm text-on-surface-variant">Calendar unavailable</span>
        )}
      </div>
      {items.length > 0 && (
        <ol className="flex flex-col overflow-hidden rounded-xl bg-surface-container shadow-sm">
          {items.map((item) => {
            const time = item.allDay
              ? "All day"
              : formatTime(item.kind === "event" ? item.event.start : (item.task.due_date as string));
            const body = (
              <>
                <span className="w-16 shrink-0 font-label-md text-label-md tabular-nums text-on-surface-variant">
                  {time}
                </span>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${item.kind === "event" ? "bg-secondary" : "bg-primary"}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate font-body-md text-body-md text-on-surface">{item.title}</span>
                {item.kind === "event" && item.event.htmlLink && (
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" aria-hidden />
                )}
                {item.kind === "task" && <CalendarClock className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />}
              </>
            );
            const rowClass =
              "flex w-full items-center gap-3 border-b border-outline-variant/40 px-md py-2.5 text-left last:border-b-0 hover:bg-surface-container-high";
            return (
              <li key={item.key}>
                {item.kind === "event" ? (
                  item.event.htmlLink ? (
                    <a href={item.event.htmlLink} target="_blank" rel="noopener noreferrer" className={rowClass}>
                      {body}
                    </a>
                  ) : (
                    <div className={rowClass}>{body}</div>
                  )
                ) : (
                  <button type="button" className={rowClass} onClick={() => onOpenTask(item.task as T)}>
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
