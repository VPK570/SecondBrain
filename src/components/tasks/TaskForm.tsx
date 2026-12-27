"use client";

import { useRef, useState } from "react";
import { Button, Chip, Field, Segmented, Sheet } from "@/components/retro";
import { blocksText } from "@/lib/blockText";
import { dueDay, dueDayKey } from "@/lib/dates";
import { discardDrafts, useDraft } from "@/lib/drafts";
import { getProjectName } from "@/lib/getProjectName";
import { useProjects, type ChecklistItem, type Task } from "@/lib/queries";
import { describeRule, nextDueDate } from "@/lib/recurrence";
import { useUser } from "@/lib/session";
import { deleteTask, moveTask, updateTask, type TaskPatch } from "@/lib/taskActions";
import {
  dayForTime,
  dayInText,
  deadlineInput,
  isFinishedDate,
  planDay,
  plannedFor,
  plannedMessage,
  setDeadline,
  type DeadlineInput,
} from "@/lib/taskWhen";
import { durationText } from "@/lib/timeline";
import { openZen } from "@/lib/zen";
import { DraftStatus } from "./DraftStatus";
import { Group } from "./Group";
import { LazyEditor } from "./LazyEditor";
import { Steps } from "./Steps";
import { useTaskFocus } from "./useTaskFocus";
import { WhenChips } from "./WhenChips";

const LENGTHS = [15, 30, 45, 60, 90, 120];
const NO_STEPS: ChecklistItem[] = [];

type Status = "todo" | "in_progress" | "done";
type Priority = "low" | "medium" | "high";

/** Repeat choices based on the deadline, or on today without one. */
function repeatChoices(due: string | null, current: string | null | undefined): string[] {
  const base = due ? dueDay(due) : new Date();
  const values = ["daily", "weekdays", `weekly:${base.getDay()}`, `monthly:${base.getDate()}`];
  // The rule stays the same when the date moves, so it may not be in this list.
  return current && values.indexOf(current) === -1 ? values.concat(current) : values;
}

/** Everything about one task. Every change saves by itself. */
export function TaskForm({ task, onClose }: { task: Task; onClose: () => void }) {
  const { id: userId } = useUser();
  const projectList = useProjects(userId);
  const focus = useTaskFocus(userId);
  const [notesOpen, setNotesOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const live = useRef(task);
  live.current = task;
  const save = async (patch: TaskPatch) => Boolean(await updateTask(userId, live.current, patch));

  const title = useDraft(
    `task:${task.id}:title`,
    task.title,
    (value) => save({ title: value.trim() }),
    (value) => value.trim() !== ""
  );
  const steps = useDraft(`task:${task.id}:steps`, task.checklist ?? NO_STEPS, (value) =>
    save({ checklist: value.filter((step) => step.text.trim()) })
  );
  const notes = useDraft<unknown>(`task:${task.id}:notes`, task.content, (value) => save({ content: value as string }));
  const deadline = useDraft<DeadlineInput>(
    `task:${task.id}:deadline`,
    deadlineInput(task),
    (value) => save(setDeadline(live.current, value)),
    // A date that is being retyped is empty for a moment, which must not drop the time.
    (value) => isFinishedDate(value.day) && Boolean(value.day || !value.time)
  );

  const done = task.status === "done";
  const timing = focus.running?.task_id === task.id;
  const planned = plannedFor(task);
  const nextRepeat = task.recurrence_rule && !done ? nextDueDate(task.recurrence_rule, task.due_date) : null;
  const doneSteps = steps.value.filter((step) => step.done).length;
  const notesPreview = blocksText(notes.value);

  /** The task with everything typed so far, for a repeat that is copied from it. */
  const typed = (): Task => ({
    ...task,
    title: title.value.trim() || task.title,
    checklist: steps.value,
    content: notes.value as string,
  });

  function plan(day: string) {
    const patch = planDay(task, day);
    void moveTask(userId, task, patch, plannedMessage(task, patch));
  }

  function setStatus(status: Status) {
    if (status !== "done") return void save({ status });
    onClose();
    void focus.finish(typed());
  }

  function startTimer() {
    void focus.start({ id: task.id, title: title.value.trim() || task.title });
    // On a laptop the focus page takes over from here.
    if (openZen(task.id)) onClose();
  }

  async function remove() {
    setDeleting(true);
    const ok = await deleteTask(userId, task);
    setDeleting(false);
    if (!ok) return;
    if (timing) void focus.stop();
    discardDrafts(`task:${task.id}:`);
    setSure(false);
    onClose();
  }

  return (
    <>
      <Field
        as="textarea"
        label="Name"
        rows={1}
        placeholder="What is it?"
        className="[&_textarea]:min-h-[48px] [&_textarea]:font-semibold [&_textarea]:[field-sizing:content]"
        value={title.value}
        error={title.value.trim() ? null : "Give it a name. Until then the old one stays."}
        onChange={(event) => title.set(event.target.value.replace(/\n/g, " "))}
        onBlur={title.flush}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
      />
      <DraftStatus of={[title, steps, notes, deadline]} />

      <WhenChips
        label="When will you do it?"
        hint="It shows up on Today that day."
        value={planned}
        onPick={plan}
        onClear={() => void moveTask(userId, task, { scheduled_for: null }, "Taken off your plan")}
      />

      <div className="mx-[3px] mt-5 flex flex-wrap gap-3">
        <Button
          variant="main"
          icon={done ? "loop" : "check"}
          className="flex-1"
          onClick={() => setStatus(done ? "todo" : "done")}
        >
          {done ? "Open again" : "Done"}
        </Button>
        {!done && (
          <Button
            icon={timing ? "stop" : "play"}
            className="flex-1"
            onClick={timing ? () => void focus.stop() : startTimer}
          >
            {timing ? "Stop timer" : "Start timer"}
          </Button>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <Field
          label="Deadline"
          type="date"
          value={deadline.value.day}
          onChange={(event) => deadline.set({ day: event.target.value, time: deadline.value.time })}
          onBlur={deadline.flush}
        />
        <Field
          label="Time"
          type="time"
          value={deadline.value.time}
          onChange={(event) => {
            const time = event.target.value;
            deadline.set({ day: deadline.value.day || (time && dayForTime(task, time)), time });
          }}
          onBlur={deadline.flush}
        />
      </div>
      <p className="mt-2 text-sub text-dim">
        {deadline.value.time && !deadline.value.day
          ? "Pick a day for this time, or tap No deadline."
          : "The last day it can be done. With a time it also gets its own spot in your day."}
      </p>
      {(deadline.value.day || deadline.value.time) && (
        <div className="mt-3 flex flex-wrap gap-3 p-[3px]">
          {deadline.value.day && deadline.value.time && (
            <Chip
              icon="x"
              onClick={() => {
                deadline.set({ day: deadline.value.day, time: "" });
                deadline.flush();
              }}
            >
              No time
            </Chip>
          )}
          <Chip
            icon="x"
            onClick={() => {
              deadline.set({ day: "", time: "" });
              deadline.flush();
            }}
          >
            No deadline
          </Chip>
        </div>
      )}

      <Field
        as="select"
        label="Project"
        className="mt-4"
        value={task.project_id ?? ""}
        disabled={projectList.status !== "ready"}
        hint={projectList.status === "error" ? "Your projects did not load, so this can't be changed right now." : undefined}
        onChange={(event) => void save({ project_id: event.target.value || null })}
      >
        <option value="">No project</option>
        {task.project_id && !projectList.projects.some((project) => project.id === task.project_id) && (
          <option value={task.project_id}>{getProjectName(task, "Its project")}</option>
        )}
        {projectList.projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.title}
          </option>
        ))}
      </Field>

      <Group label="Priority" className="[&>div]:p-0">
        <Segmented<Priority>
          label="Priority"
          value={(task.priority as Priority | null) ?? "low"}
          options={[
            { value: "low", label: "Low" },
            { value: "medium", label: "Medium" },
            { value: "high", label: "High" },
          ]}
          onChange={(priority) => void save({ priority })}
        />
      </Group>

      <Group label="How far along" className="[&>div]:p-0">
        <Segmented<Status>
          label="How far along"
          value={done ? "done" : task.status === "in_progress" ? "in_progress" : "todo"}
          options={[
            { value: "todo", label: "To do" },
            { value: "in_progress", label: "Doing" },
            { value: "done", label: "Done" },
          ]}
          onChange={setStatus}
        />
      </Group>

      <Group label="How long">
        {LENGTHS.concat(
          task.estimated_minutes && LENGTHS.indexOf(task.estimated_minutes) === -1 ? [task.estimated_minutes] : []
        ).map((minutes) => {
          const on = task.estimated_minutes === minutes;
          return (
            <Chip key={minutes} pressed={on} onClick={() => void save({ estimated_minutes: on ? null : minutes })}>
              {durationText(minutes)}
            </Chip>
          );
        })}
      </Group>

      <Field
        as="select"
        label="Repeat"
        className="mt-4"
        value={task.recurrence_rule ?? ""}
        hint={
          nextRepeat
            ? `When you finish it, the next one is made for ${dayInText(dueDayKey(nextRepeat))}. Moving this one doesn't change the others.`
            : undefined
        }
        onChange={(event) => void save({ recurrence_rule: event.target.value || null })}
      >
        <option value="">Never</option>
        {repeatChoices(task.due_date, task.recurrence_rule).map((rule) => (
          <option key={rule} value={rule}>
            {describeRule(rule)}
          </option>
        ))}
      </Field>

      <section className="mt-6">
        <h3 className="font-title text-section">
          Steps
          {steps.value.length > 0 && (
            <span className="ml-3 font-pixel text-pixel normal-case text-dim">
              {doneSteps} of {steps.value.length}
            </span>
          )}
        </h3>
        <Steps steps={steps.value} onChange={steps.set} onBlur={steps.flush} />
      </section>

      <section className="mt-6">
        <h3 className="mb-3 font-title text-section">Notes</h3>
        {notesOpen ? (
          <div onBlur={notes.flush}>
            <LazyEditor value={notes.value} onChange={notes.set} />
          </div>
        ) : (
          <>
            {notesPreview && <p className="mb-3 line-clamp-3 break-words text-body-md text-dim">{notesPreview}</p>}
            <Button icon="edit" className="ml-[3px]" onClick={() => setNotesOpen(true)}>
              {notesPreview ? "Open notes" : "Add notes"}
            </Button>
          </>
        )}
      </section>

      <div className="mx-[3px] mb-[3px] mt-8 flex">
        <Button variant="danger" icon="trash" onClick={() => setSure(true)}>
          Delete
        </Button>
      </div>

      <Sheet open={sure} onClose={() => setSure(false)} title="Delete this task?">
        <p className="break-words text-[19px]">{title.value.trim() || task.title}</p>
        <p className="mt-2 text-body-md text-dim">
          {task.recurrence_rule
            ? "It is gone for good, and it stops repeating. The ones you finished stay in Done."
            : "It is gone for good, with its steps and notes."}
        </p>
        <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
          <Button variant="main" className="flex-1" onClick={() => setSure(false)}>
            Keep it
          </Button>
          <Button variant="danger" busy={deleting} onClick={() => void remove()}>
            Delete
          </Button>
        </div>
      </Sheet>
    </>
  );
}
