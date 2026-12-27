"use client";

import { useState } from "react";
import { IconButton } from "@/components/retro";
import { HISTORY_DAYS } from "@/lib/queries";

/** The month on screen. Older ones than the app loads can't be opened. */
export function useMonth() {
  const now = new Date();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const step = (months: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + months, 1));
  const oldest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - HISTORY_DAYS);
  return {
    month,
    isNow: month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth(),
    back: month > oldest ? () => step(-1) : undefined,
    on: month < new Date(now.getFullYear(), now.getMonth(), 1) ? () => step(1) : undefined,
  };
}

/** Arrows around the name of the month. */
export function MonthNav({ month, back, on }: Pick<ReturnType<typeof useMonth>, "month" | "back" | "on">) {
  return (
    <div className="flex items-center justify-between">
      <IconButton icon="left" label="Month before" disabled={!back} onClick={back} className="-ml-3" />
      <p aria-live="polite" className="font-pixel text-pixel-lg">
        {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
      </p>
      <IconButton icon="right" label="Month after" disabled={!on} onClick={on} className="-mr-3" />
    </div>
  );
}

/** The names of the days, above a grid that starts on Monday. */
export function WeekdayNames() {
  return (
    <>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
        <span key={name} aria-hidden="true" className="text-center font-pixel text-pixel-sm text-dim">
          {name}
        </span>
      ))}
    </>
  );
}
