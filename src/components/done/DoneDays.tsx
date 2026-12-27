"use client";

import { useState } from "react";
import { Button, Icon, kinds, Section } from "@/components/retro";
import { byDay, type DoneEntry } from "@/lib/done";
import type { Task } from "@/lib/queries";
import { dayName } from "@/lib/taskWhen";
import { durationText } from "@/lib/timeline";

/** Days shown before asking for more. */
const PAGE = 7;

interface DoneDaysProps {
  entries: DoneEntry[];
  onReopen: (task: Task) => void;
}

/** What got finished, day by day, newest first. */
export function DoneDays({ entries, onReopen }: DoneDaysProps) {
  const [shown, setShown] = useState(PAGE);
  const days = byDay(entries);
  return (
    <>
      {days.slice(0, shown).map(({ day, entries: list, minutes }) => (
        <Section
          key={day}
          title={dayName(day)}
          action={
            minutes >= 1 && <span className="whitespace-nowrap font-pixel text-pixel text-dim">{durationText(minutes)} focused</span>
          }
        >
          <ul>
            {list.map((entry) => (
              <DoneRow key={entry.key} entry={entry} onReopen={onReopen} />
            ))}
          </ul>
        </Section>
      ))}
      {days.length > shown && (
        <Section>
          <Button className="ml-[3px]" onClick={() => setShown((n) => n + PAGE)}>
            Show earlier days
          </Button>
        </Section>
      )}
    </>
  );
}

function DoneRow({ entry, onReopen }: { entry: DoneEntry; onReopen: (task: Task) => void }) {
  const { type, title, minutes, task } = entry;
  const habit = type === "habit";
  const tick = (
    <span
      className={`pixel-box tick tick-on grid place-items-center text-on-fill ${habit ? "h-5 w-5 rotate-45" : "h-[22px] w-[22px]"}`}
    >
      <Icon name="check" size={18} weight={4} className={habit ? "-rotate-45" : undefined} />
    </span>
  );
  return (
    <li
      className={`${kinds[habit ? "habit" : "task"].className} -ml-2.5 grid min-h-[48px] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2`}
    >
      {task ? (
        <button type="button" onClick={() => onReopen(task)} aria-label={`Reopen ${title}`} className="grid h-11 w-11 place-items-center">
          {tick}
        </button>
      ) : (
        <span aria-hidden="true" className="grid h-11 w-11 place-items-center">
          {habit ? tick : <Icon name={type === "study" ? "book" : "clock"} className="text-kind-ink" />}
        </span>
      )}
      <span className="min-w-0 break-words py-1 text-row">{title}</span>
      {minutes !== undefined && <span className="whitespace-nowrap font-pixel text-[19px] text-kind-ink">{durationText(minutes)}</span>}
    </li>
  );
}
