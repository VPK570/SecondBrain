"use client";

import { useState } from "react";
import { Button, ButtonLink, Chip, Empty, Field, LoadState, Page, PageTop, Section, Sheet } from "@/components/retro";
import { blocksText } from "@/lib/blockText";
import { dayKey, dueDayKey } from "@/lib/dates";
import { useProjects, useTasks, type Project, type Task } from "@/lib/queries";
import { acceptTask, dropTask, reviewQueue } from "@/lib/reviewActions";
import { useUser } from "@/lib/session";
import type { TaskPatch } from "@/lib/taskActions";
import { clock, dayName, dueValue, timeOf } from "@/lib/taskWhen";

/** The tasks the AI wasn't sure about, one at a time. */
export function ReviewClient() {
  const { id: userId } = useUser();
  const taskList = useTasks(userId);
  const { projects } = useProjects(userId);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);

  const queue = reviewQueue(taskList.tasks, skipped);
  const task = queue[0];
  const next = queue.slice(1);

  async function decide(choice: () => Promise<boolean>) {
    setBusy(true);
    const ok = await choice();
    setBusy(false);
    return ok;
  }

  return (
    <Page>
      <PageTop title="Review" back="/more" />
      <LoadState of={[taskList]}>
        {!task ? (
          <Section>
            <Empty
              action={
                <ButtonLink href="/today" variant="main">
                  Go to Today
                </ButtonLink>
              }
            >
              Nothing to check. When the app isn&apos;t sure about something you said, it asks here.
            </Empty>
          </Section>
        ) : (
          <>
            <Section title="Is this right?" action={<span className="font-pixel text-pixel text-dim">{queue.length} left</span>}>
              <div className="pixel-box pixel-task mx-[3px] mt-3 p-4">
                {/* Read out again for each new one, because the buttons below stay the same. */}
                <div aria-live="polite">
                  <p className="break-words text-[21px] font-bold leading-[1.25]">{task.title}</p>
                  <Facts task={task} projects={projects} />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 p-[3px] md:flex">
                  <Button
                    variant="main"
                    icon="check"
                    className="col-span-2"
                    disabled={busy}
                    onClick={() => void decide(() => acceptTask(userId, task))}
                  >
                    Yes, keep it
                  </Button>
                  <Button icon="edit" disabled={busy} onClick={() => setEditing(task)}>
                    Change
                  </Button>
                  <Button
                    variant="danger"
                    icon="x"
                    disabled={busy}
                    onClick={() => void decide(() => dropTask(userId, task))}
                  >
                    Drop
                  </Button>
                </div>
              </div>
              {next.length > 0 && (
                <Chip
                  className="ml-[3px] mt-5"
                  onClick={() => setSkipped(skipped.filter((id) => id !== task.id).concat(task.id))}
                >
                  Not now, next one
                </Chip>
              )}
            </Section>
            {next.length > 0 && (
              <Section title="After this">
                <ul>
                  {next.slice(0, 5).map((t) => (
                    <li key={t.id} className="truncate border-b-3 border-line py-3 text-row text-dim">
                      {t.title}
                    </li>
                  ))}
                </ul>
                {next.length > 5 && <p className="pt-3 text-sub text-dim">And {next.length - 5} more</p>}
              </Section>
            )}
          </>
        )}
      </LoadState>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Change it">
        {editing && (
          <ChangeForm
            key={editing.id}
            task={editing}
            projects={projects}
            busy={busy}
            onSave={async (changes) => {
              if (await decide(() => acceptTask(userId, editing, changes))) setEditing(null);
            }}
          />
        )}
      </Sheet>
    </Page>
  );
}

function dueText(due: string) {
  const time = timeOf(due);
  return time ? `${dayName(dueDayKey(due))}, ${clock(new Date(due))}` : dayName(dueDayKey(due));
}

/** What the AI made of it, spelled out so it can be checked at a glance. */
function Facts({ task, projects }: { task: Task; projects: Project[] }) {
  const details = blocksText(task.content);
  const facts: [string, string | undefined][] = [
    ["Due", task.due_date ? dueText(task.due_date) : "No date"],
    ["Project", projects.filter((p) => p.id === task.project_id)[0]?.title],
    ["Priority", task.priority ? task.priority.charAt(0).toUpperCase() + task.priority.slice(1) : undefined],
    ["Added", task.created_at && dayName(dayKey(new Date(task.created_at)))],
  ];
  return (
    <>
      {details && <p className="mt-1.5 line-clamp-4 break-words text-[15px] text-dim">{details}</p>}
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {facts.map(
          ([name, value]) =>
            value && (
              <div key={name} className="contents">
                <dt className="font-pixel text-pixel text-dim">{name}</dt>
                <dd className="break-words font-pixel text-pixel">{value}</dd>
              </div>
            )
        )}
      </dl>
    </>
  );
}

interface ChangeFormProps {
  task: Task;
  projects: Project[];
  busy: boolean;
  onSave: (changes: TaskPatch) => void;
}

function ChangeForm({ task, projects, busy, onSave }: ChangeFormProps) {
  const [title, setTitle] = useState(task.title);
  const [day, setDay] = useState(task.due_date ? dueDayKey(task.due_date) : "");
  const [time, setTime] = useState(timeOf(task.due_date));
  const [project, setProject] = useState(task.project_id ?? "");

  function save() {
    const changes: TaskPatch = {};
    const name = title.trim();
    if (name !== task.title) changes.title = name;
    const wasDay = task.due_date ? dueDayKey(task.due_date) : "";
    // Only when it was touched, so an untouched deadline keeps its exact value.
    if (day !== wasDay || time !== timeOf(task.due_date)) changes.due_date = dueValue(day, time);
    if (project !== (task.project_id ?? "")) changes.project_id = project || null;
    onSave(changes);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) save();
      }}
    >
      <Field label="Name" className="mt-1" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Field label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <Field label="Time" type="time" value={time} disabled={!day} onChange={(e) => setTime(e.target.value)} />
      </div>
      <Field as="select" label="Project" className="mt-4" value={project} onChange={(e) => setProject(e.target.value)}>
        <option value="">No project</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </Field>
      <div className="mx-[3px] mb-[3px] mt-6 flex">
        <Button type="submit" variant="main" className="flex-1" busy={busy} disabled={!title.trim()}>
          Save and keep
        </Button>
      </div>
    </form>
  );
}
