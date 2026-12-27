"use client";

import { useState } from "react";
import { Chip, Field } from "@/components/retro";
import { dayName, isFinishedDate, quickDays } from "@/lib/taskWhen";
import { Group } from "./Group";

export interface WhenChipsProps {
  label: string;
  /** The day that is chosen now, "YYYY-MM-DD". */
  value: string | null;
  onPick: (day: string) => void;
  /** Shows a chip that takes the day away. */
  onClear?: () => void;
  hint?: string;
}

/** Today, Tomorrow, Weekend, Next week, or a date. */
export function WhenChips({ label, value, onPick, onClear, hint }: WhenChipsProps) {
  const [picking, setPicking] = useState(false);
  const [typed, setTyped] = useState("");
  const quick = quickDays();
  // On a Friday, "Tomorrow" is also "Weekend": only the first lights up.
  const match = quick.find((option) => option.day === value);

  function commit(day: string) {
    if (!day || !isFinishedDate(day)) return;
    setPicking(false);
    if (day !== value) onPick(day);
  }

  return (
    <>
      <Group label={label} hint={picking ? undefined : hint}>
        {quick.map((option) => (
          <Chip
            key={option.label}
            pressed={option === match}
            onClick={() => {
              setPicking(false);
              if (option.day !== value) onPick(option.day);
            }}
          >
            {option.label}
          </Chip>
        ))}
        <Chip
          icon="calendar"
          pressed={Boolean(value && !match)}
          aria-expanded={picking}
          onClick={() => {
            setTyped(value ?? "");
            setPicking(!picking);
          }}
        >
          {value && !match ? dayName(value) : "Pick"}
        </Chip>
        {value && onClear && (
          <Chip icon="x" onClick={onClear}>
            No day
          </Chip>
        )}
      </Group>
      {picking && (
        <div className="mt-3 flex items-end gap-3">
          <Field
            label="Pick a day"
            type="date"
            autoFocus
            className="min-w-0 flex-1"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && commit(typed)}
          />
          <Chip className="mb-[3px] mr-[3px] min-h-[48px]" disabled={!typed || !isFinishedDate(typed)} onClick={() => commit(typed)}>
            Set
          </Chip>
        </div>
      )}
    </>
  );
}
