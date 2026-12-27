"use client";

import { useState } from "react";
import useSWR from "swr";
import { Button, Chip, Icon, Sheet } from "@/components/retro";
import { apiFetch } from "@/lib/api";
import type { BriefResult } from "@/lib/brief/server";
import { dayKey, dueDayKey } from "@/lib/dates";
import { DAY_ENDS_HOUR, MAX_PICKS, type Candidate } from "@/lib/dayPlan";
import { clock, dayInText, plannedFor } from "@/lib/taskWhen";
import { durationText, freeMinutes, lateSince, type AgendaItem } from "@/lib/timeline";
import { SheetFoot } from "./SheetFoot";

interface PlanSheetProps {
  open: boolean;
  now: Date;
  /** Everything with a time today that isn't over. */
  timed: AgendaItem[];
  candidates: Candidate[];
  onClose: () => void;
  onSave: (pickedIds: string[]) => void;
}

/** The one-minute morning plan. */
export function PlanSheet({ open, ...content }: PlanSheetProps) {
  return (
    <Sheet open={open} onClose={content.onClose} title="Plan your day">
      {open && <Plan {...content} />}
    </Sheet>
  );
}

function Plan({ now, timed, candidates, onSave }: Omit<PlanSheetProps, "open">) {
  const today = dayKey(now);
  // Kept from when the sheet opened, so the list doesn't move under a finger.
  const [list] = useState(candidates);
  const [picked, setPicked] = useState<string[]>(() =>
    list.filter((c) => plannedFor(c.task) === today).map((c) => c.task.id).slice(0, MAX_PICKS)
  );
  const toggle = (id: string) =>
    setPicked((ids) => (ids.indexOf(id) !== -1 ? ids.filter((other) => other !== id) : ids.concat(id)));

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), DAY_ENDS_HOUR);
  const free = freeMinutes(timed, now.getTime(), end.getTime());

  return (
    <>
      <p className="text-body-lg">
        {timed.length ? `About ${durationText(free)} free until ${clock(end)}, around this:` : "Nothing has a time today, so the day is yours."}
      </p>
      {timed.length > 0 && (
        <ul className="mt-2 border-l-3 border-line pl-3">
          {timed.map((item) => (
            <li key={item.key} className="flex gap-3 py-0.5">
              <span className="w-[74px] shrink-0 font-pixel text-pixel-sm leading-[1.45] text-dim">{clock(new Date(item.start!))}</span>
              <span className="min-w-0 break-words text-body-md">{item.title}</span>
            </li>
          ))}
        </ul>
      )}

      <Brief
        today={today}
        onUse={(titles) =>
          setPicked(list.filter((c) => titles.indexOf(c.task.title) !== -1).map((c) => c.task.id).slice(0, MAX_PICKS))
        }
        canUse={(titles) => list.some((c) => titles.indexOf(c.task.title) !== -1)}
      />

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <h3 className="font-title text-section">Pick up to three</h3>
        <span aria-live="polite" className="font-pixel text-pixel text-task-ink">
          {picked.length} of {MAX_PICKS}
        </span>
      </div>
      <ul className="k-task">
        {list.map(({ task, why }) => {
          const on = picked.indexOf(task.id) !== -1;
          return (
            <li key={task.id}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!on && picked.length >= MAX_PICKS}
                onClick={() => toggle(task.id)}
                className="flex min-h-[52px] w-full items-center gap-3 py-1 text-left disabled:opacity-50"
              >
                <span className={`pixel-box tick ml-[3px] grid h-[22px] w-[22px] shrink-0 place-items-center ${on ? "tick-on text-on-fill" : "text-transparent"}`}>
                  <Icon name="check" size={18} weight={4} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-row">{task.title}</span>
                  <span className={`block text-sub ${why === "overdue" ? "text-late" : "text-dim"}`}>{reason({ task, why }, now)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <SheetFoot>
        <Button variant="main" className="w-full" onClick={() => onSave(picked)}>
          {picked.length ? "That is my day" : "Keep it open"}
        </Button>
      </SheetFoot>
    </>
  );
}

function reason({ task, why }: Candidate, now: Date): string {
  if (why === "overdue") return `Overdue, ${dayInText(lateSince(task), now)}`;
  if (why === "soon") return `Due ${dayInText(dueDayKey(task.due_date!), now)}`;
  if (why === "slipped") return `Planned for ${dayInText(plannedFor(task) ?? dayKey(now), now)}`;
  if (why === "started") return "Already started";
  if (why === "important") return "High priority";
  return task.due_date ? `Due ${dayInText(dueDayKey(task.due_date), now)}` : "Picked for today";
}

async function fetchBrief(day: string): Promise<BriefResult> {
  const res = await apiFetch("/api/brief", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ day, tzOffsetMinutes: new Date().getTimezoneOffset() }),
  });
  if (!res.ok) throw new Error(`brief ${res.status}`);
  return res.json();
}

interface BriefProps {
  today: string;
  canUse: (titles: string[]) => boolean;
  onUse: (titles: string[]) => void;
}

/** The daily brief, only when asked for: it costs a call to the AI. */
function Brief({ today, canUse, onUse }: BriefProps) {
  const [asked, setAsked] = useState(false);
  const { data, error, mutate } = useSWR(asked ? `brief:${today}` : null, () => fetchBrief(today), {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
  });

  if (!asked) {
    return (
      <div className="mt-4 p-[3px]">
        <Chip onClick={() => setAsked(true)}>Read me the day</Chip>
      </div>
    );
  }
  return (
    <div role="status" className="mt-4 border-3 border-line bg-panel p-3">
      {data ? (
        <>
          <ul className="space-y-1.5 text-body-md">
            {data.brief.lines.map((line, i) => (
              <li key={i} className="break-words">
                {line}
              </li>
            ))}
          </ul>
          {canUse(data.brief.top3) && (
            <div className="mt-3 p-[3px]">
              <Chip onClick={() => onUse(data.brief.top3)}>Pick its favourites</Chip>
            </div>
          )}
        </>
      ) : error ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-body-md">The summary didn&apos;t load.</p>
          <Chip onClick={() => void mutate()}>Try again</Chip>
        </div>
      ) : (
        <p className="text-body-md text-dim">Reading your day…</p>
      )}
    </div>
  );
}
