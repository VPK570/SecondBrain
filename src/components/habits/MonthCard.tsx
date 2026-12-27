"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { Section } from "@/components/retro";
import { dayKey } from "@/lib/dates";
import { dayShare, fullDays, monthDays, type LogIndex } from "@/lib/habitGrowth";
import type { Habit } from "@/lib/habitQueries";
import { dayName } from "@/lib/taskWhen";
import { MonthNav, useMonth, WeekdayNames } from "./MonthNav";

/** Four steps from nothing to everything done. */
function shade(share: number) {
  if (share === 0) return "bg-panel text-dim";
  if (share < 0.5) return "bg-habit/30 text-ink";
  return share < 1 ? "bg-habit/60 text-ink" : "bg-habit text-on-fill";
}

/** All habits together: a month at a glance. */
export function MonthCard({ habits, index }: { habits: Habit[]; index: LogIndex }) {
  const nav = useMonth();
  const today = dayKey(new Date());
  const days = useMemo(
    () => monthDays(nav.month).map((cell) => ({ ...cell, share: dayShare(habits, index, cell.day) })),
    [nav.month, habits, index]
  );
  const full = useMemo(() => fullDays(habits, index), [habits, index]);
  const past = days.filter((cell) => cell.inMonth && cell.day <= today);
  const stats = [
    { label: "Full days in a row", value: full.now },
    { label: "Most in a row", value: full.best },
    { label: nav.isNow ? "Active days this month" : "Active days", value: `${past.filter((cell) => cell.share > 0).length} of ${past.length}` },
  ];

  return (
    <Section title="Your month">
      <MonthNav {...nav} />
      <div className="mt-1 grid grid-cols-7 gap-1">
        <WeekdayNames />
        {days.map(({ day, inMonth, share }) => (
          <span
            key={day}
            title={inMonth && day <= today ? `${dayName(day)}: ${Math.round(share * 100)}%` : undefined}
            className={clsx(
              "grid h-9 place-items-center font-pixel text-pixel-sm",
              !inMonth ? "invisible" : day > today ? "text-dim" : shade(share),
              day === today && "outline outline-[3px] outline-offset-[-3px] outline-ink"
            )}
          >
            {Number(day.slice(8))}
          </span>
        ))}
      </div>
      <p className="mt-2 text-sub text-dim">The greener the day, the more you did.</p>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse justify-end">
            <dt className="text-sub text-dim">{stat.label}</dt>
            <dd className="font-title text-sheet text-habit-ink">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
