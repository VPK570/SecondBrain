"use client";

import { useState } from "react";
import clsx from "clsx";
import { Button, Mon, pottoFor, Sheet } from "@/components/retro";
import { dayKey, daysAgo } from "@/lib/dates";
import { monthDays, perDay, type HabitState } from "@/lib/habitGrowth";
import type { HabitLog } from "@/lib/habitQueries";
import { HISTORY_DAYS } from "@/lib/queries";
import { dayName } from "@/lib/taskWhen";
import { MonthNav, useMonth, WeekdayNames } from "./MonthNav";
import { daysText, growthText } from "./Plant";
import { Stepper } from "./Stepper";
import { useCount } from "./useCount";

export interface HistorySheetProps {
  /** Open while this isn't null. */
  state: HabitState | null;
  /** This habit's check-ins by day. */
  logs: Record<string, HabitLog>;
  onSet: (habit: HabitState["habit"], day: string, count: number) => Promise<unknown>;
  onEdit: (id: string) => void;
  onClose: () => void;
}

/** Every day of one habit. Tap a day to fix it. */
export function HistorySheet({ state, logs, onSet, onEdit, onClose }: HistorySheetProps) {
  return (
    <Sheet open={state !== null} onClose={onClose} title={state?.habit.name ?? ""}>
      {state && <History key={state.habit.id} state={state} logs={logs} onSet={onSet} onEdit={onEdit} />}
    </Sheet>
  );
}

function History({ state, logs, onSet, onEdit }: Omit<HistorySheetProps, "state" | "onClose"> & { state: HabitState }) {
  const { habit, days, streak, best } = state;
  const nav = useMonth();
  const today = dayKey(new Date());
  const oldest = daysAgo(HISTORY_DAYS);
  const max = perDay(habit);
  const [picked, setPicked] = useState(today);

  return (
    <div className="k-habit">
      <div className="flex items-center gap-3.5">
        <Mon name={pottoFor(days)} size={64} />
        <p className="text-body-md text-dim">
          <b className="block font-pixel text-pixel-lg font-normal text-kind-ink">{daysText(days)}</b>
          {growthText(days)}. In a row: {streak} now, {best} at best.
        </p>
      </div>

      <div className="mt-3">
        <MonthNav {...nav} />
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-1">
        <WeekdayNames />
        {monthDays(nav.month).map(({ day, inMonth }) => {
          if (!inMonth) return <span key={day} />;
          const count = logs[day]?.count ?? 0;
          const full = count >= max;
          const off = day > today || day < oldest;
          return (
            <button
              key={day}
              type="button"
              disabled={off}
              aria-pressed={max > 1 ? day === picked : full}
              aria-label={`${dayName(day)}: ${full ? "done" : count ? `${count} of ${max}` : "not done"}`}
              onClick={() => (max > 1 ? setPicked(day) : void onSet(habit, day, full ? 0 : 1))}
              className="grid h-11 place-items-center disabled:opacity-40"
            >
              <span
                className={clsx(
                  "grid h-9 w-9 place-items-center font-pixel text-pixel",
                  full ? "bg-habit text-on-fill" : count ? "border-3 border-habit text-ink" : "bg-panel text-ink",
                  (max > 1 ? day === picked : day === today) && "outline outline-[3px] outline-offset-1 outline-ink"
                )}
              >
                {Number(day.slice(8))}
              </span>
            </button>
          );
        })}
      </div>
      {max > 1 ? (
        <DayCount key={picked} name={habit.name} day={picked} saved={logs[picked]?.count ?? 0} max={max} onSet={(count) => onSet(habit, picked, count)} />
      ) : (
        <p className="mt-3 text-body-md text-dim">Forgot to tick a day? Tap it to fix it.</p>
      )}

      <div className="mx-[3px] mb-[3px] mt-5 flex">
        <Button icon="edit" onClick={() => onEdit(habit.id)}>
          Edit habit
        </Button>
      </div>
    </div>
  );
}

interface DayCountProps {
  name: string;
  day: string;
  saved: number;
  max: number;
  onSet: (count: number) => Promise<unknown>;
}

function DayCount({ name, day, saved, max, onSet }: DayCountProps) {
  const { count, set } = useCount(saved, onSet);
  return (
    <div className="mt-4 flex items-center justify-between gap-3 py-[3px]">
      <p aria-live="polite" className="font-pixel text-pixel">
        {dayName(day)}: {count} of {max}
      </p>
      <Stepper name={name} count={count} max={max} onChange={set} />
    </div>
  );
}
