"use client";

import { useState } from "react";
import { Button, Chip, Sheet } from "@/components/retro";
import { countOf, minutesOf, type DoneEntry } from "@/lib/done";
import { durationText, type TaskItem } from "@/lib/timeline";
import { SheetFoot } from "./SheetFoot";

const MAX_TITLES = 6;

interface WrapSheetProps {
  open: boolean;
  /** Everything finished today. */
  done: DoneEntry[];
  /** Open tasks without a time still to come. */
  left: TaskItem[];
  onClose: () => void;
  onSave: (droppedIds: string[]) => void;
}

/** The evening wrap-up: what you did, and what happens to the rest. */
export function WrapSheet({ open, ...content }: WrapSheetProps) {
  return (
    <Sheet open={open} onClose={content.onClose} title="Wrap up your day">
      {open && <Wrap {...content} />}
    </Sheet>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Wrap({ done, left, onSave }: Omit<WrapSheetProps, "open">) {
  const [list] = useState(left);
  const [dropped, setDropped] = useState<string[]>([]);
  const move = list.length - dropped.length;
  const finished = done.filter((entry) => entry.type === "task" || entry.type === "habit");
  const time = minutesOf(done, "focus") + minutesOf(done, "study");
  const summary = [
    countOf(done, "task") && plural(countOf(done, "task"), "task"),
    countOf(done, "habit") && plural(countOf(done, "habit"), "habit"),
    time >= 1 && `${durationText(time)} of focus`,
  ].filter(Boolean);

  const button = !list.length
    ? "Good night"
    : [move && `Move ${move} to tomorrow`, dropped.length && `drop ${dropped.length}`].filter(Boolean).join(", ");

  return (
    <>
      <h3 className="font-title text-section">You did</h3>
      <p className="mt-1 font-pixel text-pixel-lg text-habit-ink">{summary.join(", ") || "A quiet day. That counts too."}</p>
      {finished.length > 0 && (
        <p className="mt-1.5 break-words text-body-md text-dim">
          {finished.slice(0, MAX_TITLES).map((entry) => entry.title).join(", ")}
          {finished.length > MAX_TITLES && `, and ${finished.length - MAX_TITLES} more`}
        </p>
      )}

      {list.length > 0 ? (
        <>
          <h3 className="mt-6 font-title text-section">Still open</h3>
          <ul>
            {list.map(({ task }) => {
              const drop = dropped.indexOf(task.id) !== -1;
              return (
                <li key={task.id} className="border-b-3 border-line py-3">
                  <p className="break-words text-row">{task.title}</p>
                  <div role="group" aria-label={`What to do with ${task.title}`} className="mt-1.5 flex flex-wrap gap-3 p-[3px]">
                    <Chip pressed={!drop} onClick={() => setDropped((ids) => ids.filter((id) => id !== task.id))}>
                      Tomorrow
                    </Chip>
                    <Chip pressed={drop} onClick={() => !drop && setDropped((ids) => ids.concat(task.id))}>
                      Drop
                    </Chip>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-body-md text-dim">Dropped tasks leave today and stay in Tasks.</p>
        </>
      ) : (
        <p className="mt-6 text-body-lg">Nothing is left over. Rest well.</p>
      )}
      <SheetFoot>
        <Button variant="main" className="w-full" onClick={() => onSave(dropped)}>
          {button.charAt(0).toUpperCase() + button.slice(1)}
        </Button>
      </SheetFoot>
    </>
  );
}
