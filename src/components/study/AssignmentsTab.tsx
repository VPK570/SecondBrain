"use client";

import { useState } from "react";
import { Button, Empty, Row, Segmented } from "@/components/retro";
import { dayKey } from "@/lib/dates";
import { finishAssignment } from "@/lib/dayActions";
import type { Assignment, Subject } from "@/lib/queries";
import { daysBetween } from "@/lib/timeline";
import { saveRow } from "./actions";
import { DaysLeft } from "./Deadlines";
import { dateText } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";

type Filter = "todo" | "done" | "all";
const isDone = (a: Assignment) => a.status === "done";

interface AssignmentsTabProps {
  userId: string;
  subjects: Subject[];
  assignments: Assignment[];
  now: Date;
  onEdit: OpenEdit;
}

export function AssignmentsTab({ userId, subjects, assignments, now, onEdit }: AssignmentsTabProps) {
  const [filter, setFilter] = useState<Filter>("todo");
  const today = dayKey(now);
  const done = assignments.filter(isDone).length;
  const shown = assignments
    .filter((a) => filter === "all" || isDone(a) === (filter === "done"))
    .sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || a.due_date.localeCompare(b.due_date));
  const add = (
    <Button variant="main" icon="plus" disabled={!subjects.length} onClick={() => onEdit({ kind: "assignment", row: null })}>
      Add assignment
    </Button>
  );

  if (!assignments.length) {
    return (
      <Empty action={add}>{subjects.length ? "No assignments yet." : "Add a subject first, then its assignments."}</Empty>
    );
  }
  return (
    <>
      <Segmented<Filter>
        label="Which assignments"
        className="max-w-[420px]"
        value={filter}
        options={[
          { value: "todo", label: `To do ${assignments.length - done}` },
          { value: "done", label: `Done ${done}` },
          { value: "all", label: "All" },
        ]}
        onChange={setFilter}
      />
      <div className="py-2">
        {shown.map((a) => {
          const subject = subjects.find((s) => s.id === a.subject_id)?.name;
          const days = daysBetween(today, a.due_date.slice(0, 10));
          return (
            <Row
              key={a.id}
              kind="task"
              title={a.title}
              sub={[subject, (isDone(a) || Math.abs(days) > 1) && dateText(a.due_date, now), a.priority === "high" && "high priority", a.priority === "low" && "low priority"]
                .filter(Boolean)
                .join(", ")}
              at={isDone(a) ? undefined : <DaysLeft days={days} />}
              done={isDone(a)}
              onToggle={() => void (isDone(a) ? saveRow("assignments", userId, a.id, { status: "todo" }) : finishAssignment(userId, a))}
              onOpen={() => onEdit({ kind: "assignment", row: a })}
            />
          );
        })}
        {!shown.length && (
          <p className="py-3 text-body-lg text-dim">{filter === "done" ? "Nothing finished yet." : "All done."}</p>
        )}
      </div>
      <div className="p-[3px]">{add}</div>
    </>
  );
}
