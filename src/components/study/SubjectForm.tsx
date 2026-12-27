"use client";

import { useState, type FormEvent } from "react";
import { Field } from "@/components/retro";
import type { Subject } from "@/lib/queries";
import { deleteRow, saveRow } from "./actions";
import { FormButtons } from "./FormButtons";
import { isWholeDay } from "./studyFacts";

/** The colour the database gives a new subject. A colour box can't be empty. */
const FIRST_COLOR = "#6750A4";

interface SubjectFormProps {
  userId: string;
  /** Null adds a new one. */
  subject: Subject | null;
  onClose: () => void;
}

export function SubjectForm({ userId, subject, onClose }: SubjectFormProps) {
  const [name, setName] = useState(subject?.name ?? "");
  const [exam, setExam] = useState(subject?.exam_date?.slice(0, 10) ?? "");
  const [color, setColor] = useState(subject?.color ?? FIRST_COLOR);
  const [saving, setSaving] = useState(false);
  const canSave = name.trim() !== "" && (exam === "" || isWholeDay(exam));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || saving) return;
    setSaving(true);
    const saved = await saveRow("subjects", userId, subject?.id ?? null, { name: name.trim(), exam_date: exam || null, color });
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <form onSubmit={save}>
      <Field label="Name" value={name} placeholder="Operating systems" onChange={(event) => setName(event.target.value)} />
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_96px] gap-4">
        <Field type="date" label="Exam, if you know it" value={exam} onChange={(event) => setExam(event.target.value)} />
        <Field type="color" label="Colour" value={color} onChange={(event) => setColor(event.target.value)} />
      </div>
      <FormButtons
        saveLabel={subject ? "Save" : "Add"}
        canSave={canSave}
        saving={saving}
        onClose={onClose}
        removal={
          subject
            ? {
                title: "Delete this subject?",
                name: subject.name,
                text: "Its topics, study time, tests and assignments are deleted with it, for good.",
                run: () => deleteRow("subjects", userId, subject.id),
              }
            : undefined
        }
      />
    </form>
  );
}
