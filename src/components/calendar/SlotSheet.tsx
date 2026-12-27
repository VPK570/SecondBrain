"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Chip, Field, Sheet } from "@/components/retro";
import { draftSpan, moveStart, newDraft } from "@/lib/calendarDraft";
import { dayText, snapUp, taskMinutes, timeText, type GridItem } from "@/lib/calendarLayout";
import { freeSlots } from "@/lib/calendarSlots";
import { dayKey } from "@/lib/dates";
import type { Task } from "@/lib/queries";

interface SlotSheetProps {
  task: Task | null;
  items: GridItem[];
  /** The earliest moment to offer. */
  from: number;
  today: string;
  /** Set when events are missing, so a time offered as free may not be. */
  unsure: boolean;
  onClose: () => void;
  onChoose: (task: Task, start: number) => void;
  onOpenTask: (task: Task) => void;
}

/** Gives a task a time without dragging: the next free times, or any other one. */
export function SlotSheet({ task, onClose, ...rest }: SlotSheetProps) {
  return (
    <Sheet open={task !== null} onClose={onClose} title="Pick a time">
      {task && <Slots key={task.id} task={task} {...rest} />}
    </Sheet>
  );
}

function Slots({ task, items, from, today, unsure, onChoose, onOpenTask }: Omit<SlotSheetProps, "task" | "onClose"> & { task: Task }) {
  const minutes = taskMinutes(task);
  // The offers stay put while the sheet is open, even when the clock moves on.
  const opened = useRef(from).current;
  const groups = useMemo(() => {
    const busy = items.filter((item) => !item.allDay && !item.done && item.key !== `t:${task.id}`);
    const byDay: { day: string; starts: number[] }[] = [];
    freeSlots({ busy, from: opened, minutes }).forEach((start) => {
      const day = dayKey(new Date(start));
      const last = byDay[byDay.length - 1];
      if (last?.day === day) last.starts.push(start);
      else byDay.push({ day, starts: [start] });
    });
    return byDay;
  }, [items, opened, minutes, task.id]);
  const [other, setOther] = useState(() => newDraft(groups[0]?.starts[0] ?? snapUp(opened), minutes));

  return (
    <>
      <p className="break-words text-[19px] font-semibold leading-tight">{task.title}</p>
      <p className="mt-1 text-body-md text-dim">
        {unsure ? "Your Google events are not here right now, so check these times yourself." : `Free for ${minutes} minutes:`}
      </p>
      {groups.map(({ day, starts }) => (
        <div key={day} role="group" aria-label={dayText(day, today)} className="mt-3">
          <p className="font-pixel text-[19px] text-dim">{dayText(day, today)}</p>
          <div className="mt-1.5 flex flex-wrap gap-3 p-[3px]">
            {starts.map((start) => (
              <Chip key={start} onClick={() => onChoose(task, start)}>
                {timeText(start)}
              </Chip>
            ))}
          </div>
        </div>
      ))}
      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          onChoose(task, draftSpan(other).start);
        }}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <Field
            label="Another day"
            type="date"
            required
            value={other.startDay}
            onChange={(e) => setOther((d) => moveStart(d, { startDay: e.target.value }))}
          />
          <Field
            label="Time"
            type="time"
            required
            value={other.startTime}
            onChange={(e) => setOther((d) => moveStart(d, { startTime: e.target.value }))}
          />
        </div>
        <div className="mx-[3px] mb-[3px] mt-5 flex flex-wrap gap-3">
          <Button type="submit" variant="main" className="flex-1">
            Use this time
          </Button>
          <Button onClick={() => onOpenTask(task)}>Open task</Button>
        </div>
      </form>
    </>
  );
}
