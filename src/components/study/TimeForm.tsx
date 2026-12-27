"use client";

import { useState, type FormEvent } from "react";
import { Chip, Field } from "@/components/retro";
import { dayKey } from "@/lib/dates";
import type { StudySession, Topic } from "@/lib/queries";
import { deleteRow, logStudy, saveRow } from "./actions";
import { FormButtons } from "./FormButtons";
import { isWholeDay } from "./studyFacts";

const QUICK_MINUTES = [15, 30, 45, 60, 90];
const MAX_MINUTES = 480;

interface TimeFormProps {
  userId: string;
  subjectId: string;
  /** Null logs new time. */
  session: StudySession | null;
  /** The subject's topics, to pick what it was spent on. */
  topics: Topic[];
  /** Picked when it opens. */
  topicId: string | null;
  onClose: () => void;
}

export function TimeForm({ userId, subjectId, session, topics, topicId, onClose }: TimeFormProps) {
  const [minutes, setMinutes] = useState(String(session?.duration_minutes ?? 30));
  const [date, setDate] = useState(session?.date.slice(0, 10) ?? dayKey(new Date()));
  const [notes, setNotes] = useState(session?.notes ?? "");
  const [picked, setPicked] = useState<string[]>(topicId ? [topicId] : []);
  const [saving, setSaving] = useState(false);

  const duration = Number(minutes);
  const canSave = Number.isInteger(duration) && duration >= 1 && duration <= MAX_MINUTES && isWholeDay(date);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || saving) return;
    setSaving(true);
    const values = { duration_minutes: duration, date, notes: notes.trim() || null };
    const ok = session
      ? await saveRow("study_sessions", userId, session.id, values)
      : await logStudy(userId, { ...values, subject_id: subjectId }, picked);
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <form onSubmit={save}>
      <div className="grid grid-cols-2 gap-4">
        <Field
          type="number"
          inputMode="numeric"
          label="Minutes"
          min={1}
          max={MAX_MINUTES}
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
        />
        <Field type="date" label="Day" value={date} onChange={(event) => setDate(event.target.value)} />
      </div>
      <div className="flex flex-wrap gap-3 p-[3px] pt-4">
        {QUICK_MINUTES.map((value) => (
          <Chip key={value} pressed={duration === value} aria-label={`${value} minutes`} onClick={() => setMinutes(String(value))}>
            {value}
          </Chip>
        ))}
      </div>
      {!session && topics.length > 0 && (
        <div role="group" aria-label="Topics" className="mt-4">
          <p className="font-pixel text-[19px] leading-[1.15] text-dim">Topics</p>
          <div className="flex max-h-[190px] flex-wrap gap-3 overflow-y-auto p-[3px] pt-2">
            {topics.map((topic) => {
              const on = picked.indexOf(topic.id) >= 0;
              return (
                <Chip
                  key={topic.id}
                  pressed={on}
                  className="max-w-full"
                  onClick={() => setPicked(on ? picked.filter((id) => id !== topic.id) : picked.concat(topic.id))}
                >
                  <span className="truncate">{topic.name}</span>
                </Chip>
              );
            })}
          </div>
        </div>
      )}
      <Field label="Note" className="mt-4" value={notes} placeholder="Optional" onChange={(event) => setNotes(event.target.value)} />
      <FormButtons
        saveLabel={session ? "Save" : "Log it"}
        canSave={canSave}
        saving={saving}
        onClose={onClose}
        removal={
          session
            ? {
                title: "Delete this study time?",
                name: `${session.duration_minutes} minutes`,
                text: "It no longer counts in your week.",
                run: () => deleteRow("study_sessions", userId, session.id),
              }
            : undefined
        }
      />
    </form>
  );
}
