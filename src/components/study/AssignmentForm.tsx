"use client";

import { useState, type FormEvent } from "react";
import { Field, Segmented } from "@/components/retro";
import type { Assignment, Subject } from "@/lib/queries";
import { deleteRow, saveRow } from "./actions";
import { FormButtons } from "./FormButtons";
import { isWholeDay } from "./studyFacts";
import { SubjectField } from "./SubjectField";

interface AssignmentFormProps {
  userId: string;
  subjects: Subject[];
  /** Null adds a new one. */
  assignment: Assignment | null;
  onClose: () => void;
}

export function AssignmentForm({ userId, subjects, assignment, onClose }: AssignmentFormProps) {
  const [title, setTitle] = useState(assignment?.title ?? "");
  const [subjectId, setSubjectId] = useState(assignment?.subject_id ?? subjects[0]?.id ?? "");
  const [due, setDue] = useState(assignment?.due_date.slice(0, 10) ?? "");
  const [priority, setPriority] = useState(assignment?.priority ?? "medium");
  const [saving, setSaving] = useState(false);
  const canSave = title.trim() !== "" && subjectId !== "" && isWholeDay(due);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || saving) return;
    setSaving(true);
    const saved = await saveRow("assignments", userId, assignment?.id ?? null, {
      title: title.trim(),
      subject_id: subjectId,
      due_date: due,
      priority,
    });
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <form onSubmit={save}>
      <Field label="Title" value={title} placeholder="Lab report 3" onChange={(event) => setTitle(event.target.value)} />
      <SubjectField className="mt-4" subjects={subjects} value={subjectId} onChange={setSubjectId} />
      <Field type="date" label="Due" className="mt-4" value={due} onChange={(event) => setDue(event.target.value)} />
      <p className="mt-4 font-pixel text-[19px] leading-[1.15] text-dim">Priority</p>
      <Segmented
        label="Priority"
        className="mt-2"
        value={priority}
        options={[
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" },
        ]}
        onChange={setPriority}
      />
      <FormButtons
        saveLabel={assignment ? "Save" : "Add"}
        canSave={canSave}
        saving={saving}
        onClose={onClose}
        removal={
          assignment
            ? {
                title: "Delete this assignment?",
                name: assignment.title,
                text: "It is gone for good.",
                run: () => deleteRow("assignments", userId, assignment.id),
              }
            : undefined
        }
      />
    </form>
  );
}
