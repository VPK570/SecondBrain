"use client";

import { useState } from "react";
import { Button, Field, IconButton, Sheet } from "@/components/retro";
import type { Project, Task } from "@/lib/queries";
import { countText, deleteTasks, finishTasks, moveTasks } from "@/lib/taskBulk";
import { isDone } from "@/lib/taskList";
import { dayInText, planDay } from "@/lib/taskWhen";
import { WhenChips } from "./WhenChips";

export interface PickBarProps {
  userId: string;
  picked: Task[];
  /** Every task the filters show. */
  total: number;
  projects: Project[];
  onAll: () => void;
  /** Leave picking, because it is done or was cancelled. */
  onEnd: () => void;
}

/** What to do with the picked tasks. Sticks to the bottom of the screen. */
export function PickBar({ userId, picked, total, projects, onAll, onEnd }: PickBarProps) {
  const [sheet, setSheet] = useState<"move" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const none = picked.length === 0;
  const anyOpen = picked.some((task) => !isDone(task));

  async function run(work: () => Promise<boolean>) {
    setBusy(true);
    const ok = await work();
    setBusy(false);
    // When it didn't work they stay picked, for another try.
    if (!ok) return;
    setSheet(null);
    onEnd();
  }

  const toDay = (day: string) =>
    run(() => moveTasks(userId, picked, (task) => planDay(task, day), `${countText(picked.length)} planned for ${dayInText(day)}`));
  const toProject = (id: string) => {
    const name = projects.find((project) => project.id === id)?.title;
    return run(() =>
      moveTasks(
        userId,
        picked,
        () => ({ project_id: id || null }),
        name ? `${countText(picked.length)} moved to ${name}` : `${countText(picked.length)} taken out of their project`
      )
    );
  };

  return (
    <div role="region" aria-label="Picked tasks" className="sticky bottom-0 z-10 mt-4 border-t-3 border-line bg-bg px-[18px] py-3">
      <div className="flex items-center justify-between gap-3">
        <p aria-live="polite" className="font-pixel text-pixel">
          {none ? "Tap the ones you want" : `${countText(picked.length)} picked`}
        </p>
        <div className="flex items-center gap-2">
          {picked.length < total && (
            <button type="button" onClick={onAll} className="min-h-[44px] px-2 font-pixel text-pixel text-task-ink">
              All {total}
            </button>
          )}
          <IconButton icon="x" label="Stop picking" onClick={onEnd} className="-mr-2" />
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-3 p-[3px]">
        <Button variant="main" icon="check" disabled={none || !anyOpen} busy={busy} onClick={() => void run(() => finishTasks(userId, picked))}>
          Done
        </Button>
        <Button icon="calendar" disabled={none} busy={busy} onClick={() => setSheet("move")}>
          Move
        </Button>
        <Button variant="danger" icon="trash" disabled={none} busy={busy} onClick={() => setSheet("delete")}>
          Delete
        </Button>
      </div>

      <Sheet open={sheet === "move"} onClose={() => setSheet(null)} title={`Move ${countText(picked.length)}`}>
        <WhenChips label="To a day" value={null} onPick={(day) => void toDay(day)} hint="Deadlines that are earlier move along." />
        <Field
          as="select"
          label="Or to a project"
          className="mb-[3px] mt-4"
          value="pick"
          disabled={busy}
          onChange={(event) => void toProject(event.target.value)}
        >
          <option value="pick" disabled>
            Choose one
          </option>
          <option value="">No project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </Field>
      </Sheet>

      <Sheet open={sheet === "delete"} onClose={() => setSheet(null)} title={`Delete ${countText(picked.length)}?`}>
        <ul className="list-disc pl-5 text-[17px]">
          {picked.slice(0, 5).map((task) => (
            <li key={task.id} className="mt-1 break-words">
              {task.title}
            </li>
          ))}
        </ul>
        {picked.length > 5 && <p className="mt-2 text-body-md text-dim">And {picked.length - 5} more.</p>}
        <p className="mt-3 text-body-md text-dim">
          They are gone for good, with their steps and notes.
          {picked.some((task) => task.recurrence_rule && !isDone(task)) && " The ones that repeat stop repeating."}
        </p>
        <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
          <Button variant="main" className="flex-1" onClick={() => setSheet(null)}>
            Keep them
          </Button>
          <Button variant="danger" busy={busy} onClick={() => void run(() => deleteTasks(userId, picked))}>
            Delete
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

