"use client";

import { SwipeRow } from "@/components/retro";
import { countText, perDay, streakText, type HabitState } from "@/lib/habitGrowth";
import { Stepper } from "./Stepper";
import { useCount } from "./useCount";

export interface HabitRowProps {
  state: HabitState;
  /** Set how often it was done today. */
  onCount: (state: HabitState, count: number) => Promise<unknown>;
  onOpen: (id: string) => void;
}

/** A habit under "Today": one tap ticks it, and habits with a target can also count up. */
export function HabitRow({ state, onCount, onOpen }: HabitRowProps) {
  const { habit, log, count: total } = state;
  const max = perDay(habit);
  const today = useCount(log?.count ?? 0, (count) => onCount(state, count));
  const ticked = today.count >= max;
  // Through the counter when there is one, so earlier taps can't be saved after this.
  const toggle = () => (max > 1 ? today.set(ticked ? 0 : max) : void onCount(state, ticked ? 0 : max));
  const inPeriod = total - (log?.count ?? 0) + today.count;

  return (
    <SwipeRow
      kind="habit"
      title={habit.name}
      sub={[countText(habit, inPeriod), streakText(state)].filter(Boolean).join(", ") || (state.days ? "Every day" : "New habit")}
      done={ticked}
      onToggle={toggle}
      onOpen={() => onOpen(habit.id)}
      at={max > 1 ? <Stepper name={habit.name} count={today.count} max={max} onChange={today.set} /> : undefined}
    />
  );
}
