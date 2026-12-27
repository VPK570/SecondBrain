"use client";

import { useState, type FormEvent } from "react";
import { Button, Chip, Field } from "@/components/retro";
import type { Topic } from "@/lib/queries";
import { deleteRow, saveRow } from "./actions";
import { FormButtons } from "./FormButtons";

export const CONFIDENCE: { value: Topic["confidence"]; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "weak", label: "Weak" },
  { value: "medium", label: "Medium" },
  { value: "strong", label: "Strong" },
];
export const confidenceLabel = (value: string) => CONFIDENCE.find((c) => c.value === value)?.label ?? "Not started";

interface TopicFormProps {
  userId: string;
  subjectId: string;
  /** Null adds a new one, under `parent` if there is one. */
  topic: Topic | null;
  parent: Topic | null;
  onClose: () => void;
  onLogTime: (topic: Topic) => void;
  onAddUnder: (topic: Topic) => void;
}

export function TopicForm({ userId, subjectId, topic, parent, onClose, onLogTime, onAddUnder }: TopicFormProps) {
  const [name, setName] = useState(topic?.name ?? "");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    const saved = await saveRow(
      "topics",
      userId,
      topic?.id ?? null,
      topic ? { name: name.trim() } : { name: name.trim(), subject_id: subjectId, parent_id: parent?.id ?? null }
    );
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <form onSubmit={save}>
      {parent && <p className="mb-3 break-words text-body-md text-dim">Under {parent.name}</p>}
      <Field label="Name" value={name} placeholder="Deadlocks" onChange={(event) => setName(event.target.value)} />
      {topic && (
        <>
          <p className="mt-5 font-pixel text-[19px] leading-[1.15] text-dim">How well do you know it?</p>
          <div role="group" aria-label="How well do you know it?" className="flex flex-wrap gap-3 p-[3px] pt-2">
            {CONFIDENCE.map((choice) => (
              <Chip
                key={choice.value}
                pressed={topic.confidence === choice.value}
                onClick={() =>
                  void saveRow("topics", userId, topic.id, {
                    confidence: choice.value,
                    last_studied_at: new Date().toISOString(),
                  })
                }
              >
                {choice.label}
              </Chip>
            ))}
          </div>
          <div className="mx-[3px] mt-5 flex flex-wrap gap-3">
            <Button icon="clock" onClick={() => onLogTime(topic)}>
              Log study time
            </Button>
            <Button icon="plus" onClick={() => onAddUnder(topic)}>
              Add subtopic
            </Button>
          </div>
        </>
      )}
      <FormButtons
        saveLabel={topic ? "Save" : "Add"}
        canSave={name.trim() !== ""}
        saving={saving}
        onClose={onClose}
        removal={
          topic
            ? {
                title: "Delete this topic?",
                name: topic.name,
                text: "Its subtopics are deleted with it, for good. Study time you logged stays.",
                run: () => deleteRow("topics", userId, topic.id),
              }
            : undefined
        }
      />
    </form>
  );
}
