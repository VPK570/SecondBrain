"use client";

import { Chip, kinds, type Kind } from "@/components/retro";
import { openUsageAccess } from "@/lib/native";
import { minutesOf, type DoneEntry, type Range } from "@/lib/done";
import { durationText } from "@/lib/timeline";
import { useScreenTime } from "./useScreenTime";

interface TimeSpentProps {
  range: Range;
  /** First day of the range, "YYYY-MM-DD". */
  from: string;
  entries: DoneEntry[];
  projects: { name: string; minutes: number }[];
}

/** Focus, study and screen time as bars, then focus time per project. */
export function TimeSpent({ range, from, entries, projects }: TimeSpentProps) {
  const screen = useScreenTime(range, from);
  const focus = minutesOf(entries, "focus");
  const study = minutesOf(entries, "study");
  const most = Math.max(focus, study, screen?.minutes ?? 0, 1);

  return (
    <>
      {focus + study < 1 && (
        <p className="text-body-md text-dim">Press Start on a task and your time shows up here.</p>
      )}
      {focus >= 1 && <TimeBar kind="task" name="Focus" minutes={focus} most={most} />}
      {study >= 1 && <TimeBar kind="task" name="Study" minutes={study} most={most} />}
      {screen?.allowed && <TimeBar kind="event" name="Screen" minutes={screen.minutes} most={most} />}
      {screen?.allowed && screen.top && <p className="mt-1.5 text-sub text-dim">Mostly {screen.top}</p>}
      {screen && !screen.allowed && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="min-w-0 text-body-md text-dim">See your screen time next to this.</p>
          <Chip className="mr-[3px] shrink-0" onClick={() => void openUsageAccess()}>
            Turn on
          </Chip>
        </div>
      )}
      {projects.length > 0 && (
        <>
          <h3 className="mt-5 font-pixel text-pixel text-dim">Focus by project</h3>
          {projects.map((project) => (
            <TimeBar key={project.name} kind="task" {...project} most={projects[0].minutes} />
          ))}
        </>
      )}
    </>
  );
}

function TimeBar({ kind, name, minutes, most }: { kind: Kind; name: string; minutes: number; most: number }) {
  return (
    <div className={`${kinds[kind].className} mt-2 grid grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-2.5 font-pixel text-[19px] leading-[1.2]`}>
      <span className="min-w-0 break-words">{name}</span>
      <span
        aria-hidden="true"
        className="h-[18px] min-w-[10px] bg-[repeating-linear-gradient(90deg,rgb(var(--c))_0_10px,transparent_10px_13px)]"
        style={{ width: `${(minutes / most) * 100}%` }}
      />
      <span className="whitespace-nowrap">{durationText(minutes)}</span>
    </div>
  );
}
