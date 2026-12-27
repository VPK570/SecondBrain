"use client";

import { useEffect, useRef, useState } from "react";
import { IconButton, Mon, pottoFor } from "@/components/retro";
import { Progress } from "@/components/tasks/Progress";
import { nextGrowth, streakText, type HabitState } from "@/lib/habitGrowth";

export interface PlantProps {
  state: HabitState;
  onHistory: (id: string) => void;
  onEdit: (id: string) => void;
}

export const daysText = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

/** "9 more to flower". */
export function growthText(days: number): string {
  const goal = nextGrowth(days);
  return goal ? `${goal - days} more to ${goal === 4 ? "sprout" : "flower"}` : "In full flower";
}

/** One habit's own Potto and how far it has grown. */
export function Plant({ state, onHistory, onEdit }: PlantProps) {
  const { habit, days } = state;
  const goal = nextGrowth(days);

  // It hops when it gets a new day.
  const before = useRef(days);
  const [hops, setHops] = useState(0);
  useEffect(() => {
    if (days > before.current) setHops((n) => n + 1);
    before.current = days;
  }, [days]);

  return (
    <li className="k-habit grid grid-cols-[64px_minmax(0,1fr)_44px] items-center gap-3.5 border-b-3 border-line py-2">
      <Mon key={hops} name={pottoFor(days)} size={64} className={hops ? "animate-hop-once" : undefined} />
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 break-words font-title text-card">{habit.name}</h3>
          <span className="shrink-0 font-pixel text-[19px] leading-[1.2] text-kind-ink">{daysText(days)}</span>
        </div>
        <p className="text-body-md text-dim">{[growthText(days), streakText(state)].filter(Boolean).join(", ")}</p>
        <Progress done={goal ? days : 1} total={goal ?? 1} label={growthText(days)} className="mt-2" />
      </div>
      <div className="-mr-2 flex flex-col">
        <IconButton icon="calendar" label={`History of ${habit.name}`} onClick={() => onHistory(habit.id)} />
        <IconButton icon="edit" label={`Edit ${habit.name}`} onClick={() => onEdit(habit.id)} />
      </div>
    </li>
  );
}
