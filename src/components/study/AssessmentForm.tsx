"use client";

import { useState, type FormEvent } from "react";
import { Field } from "@/components/retro";
import type { Assessment, Subject } from "@/lib/queries";
import { deleteRow, saveRow } from "./actions";
import { FormButtons } from "./FormButtons";
import { isWholeDay } from "./studyFacts";
import { SubjectField } from "./SubjectField";

const TYPES = [
  { value: "quiz", label: "Quiz" },
  { value: "test", label: "Test" },
  { value: "midterm", label: "Midterm" },
  { value: "final", label: "Final" },
  { value: "other", label: "Other" },
];
export const typeLabel = (type: string) => TYPES.find((t) => t.value === type)?.label ?? "Test";

/** Null for an empty box, NaN for something that isn't a whole number the database takes. */
function marks(text: string, least: number): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= least ? value : NaN;
}

interface AssessmentFormProps {
  userId: string;
  subjects: Subject[];
  /** Null adds a new one. */
  assessment: Assessment | null;
  onClose: () => void;
}

export function AssessmentForm({ userId, subjects, assessment, onClose }: AssessmentFormProps) {
  const [title, setTitle] = useState(assessment?.title ?? "");
  const [subjectId, setSubjectId] = useState(assessment?.subject_id ?? subjects[0]?.id ?? "");
  const [type, setType] = useState(assessment?.type ?? "quiz");
  const [date, setDate] = useState(assessment?.date.slice(0, 10) ?? "");
  const [got, setGot] = useState(assessment?.obtained_marks?.toString() ?? "");
  const [max, setMax] = useState(assessment?.max_marks?.toString() ?? "");
  const [notes, setNotes] = useState(assessment?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const obtained_marks = marks(got, 0);
  const max_marks = marks(max, 1);
  const wrongMarks = [obtained_marks, max_marks].some((value) => value !== null && isNaN(value));
  const canSave = title.trim() !== "" && subjectId !== "" && isWholeDay(date) && !wrongMarks;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || saving) return;
    setSaving(true);
    const saved = await saveRow("assessments", userId, assessment?.id ?? null, {
      title: title.trim(),
      subject_id: subjectId,
      type,
      date,
      obtained_marks,
      max_marks,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <form onSubmit={save}>
      <Field label="Title" value={title} placeholder="Unit test 2" onChange={(event) => setTitle(event.target.value)} />
      <SubjectField className="mt-4" subjects={subjects} value={subjectId} onChange={setSubjectId} />
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Field as="select" label="Type" value={type} onChange={(event) => setType(event.target.value)}>
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Field>
        <Field type="date" label="Day" value={date} onChange={(event) => setDate(event.target.value)} />
        <Field type="number" inputMode="numeric" min={0} label="Marks you got" value={got} onChange={(event) => setGot(event.target.value)} />
        <Field type="number" inputMode="numeric" min={1} label="Out of" value={max} onChange={(event) => setMax(event.target.value)} />
      </div>
      {wrongMarks && (
        <p role="alert" className="mt-2 text-sub text-late">
          Marks are whole numbers, and &quot;out of&quot; is at least 1.
        </p>
      )}
      <Field label="Note" className="mt-4" value={notes} placeholder="Optional" onChange={(event) => setNotes(event.target.value)} />
      <FormButtons
        saveLabel={assessment ? "Save" : "Add"}
        canSave={canSave}
        saving={saving}
        onClose={onClose}
        removal={
          assessment
            ? {
                title: "Delete this test?",
                name: assessment.title,
                text: "Its marks and note go with it.",
                run: () => deleteRow("assessments", userId, assessment.id),
              }
            : undefined
        }
      />
    </form>
  );
}
