"use client";

import { useMemo, useState } from "react";
import { Empty, Pill, type Kind } from "@/components/retro";
import { dayKey } from "@/lib/dates";
import type { Subject, Topic } from "@/lib/queries";
import { getTopicsByPriority, REVIEW_FROM } from "@/lib/smartRevision";
import { daysBetween } from "@/lib/timeline";
import { daysText, studiedText } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";
import { CONFIDENCE, confidenceLabel } from "./TopicForm";

const FIRST = 15;
const PILL: Record<Topic["confidence"], Kind | undefined> = {
  not_started: undefined,
  weak: "note",
  medium: "task",
  strong: "habit",
};

interface RevisionTabProps {
  subjects: Subject[];
  topics: Topic[];
  now: Date;
  onEdit: OpenEdit;
}

export function RevisionTab({ subjects, topics, now, onEdit }: RevisionTabProps) {
  const [all, setAll] = useState(false);
  const today = dayKey(now);
  const ranked = useMemo(
    () =>
      getTopicsByPriority(
        topics.map((topic) => {
          const subject = subjects.find((s) => s.id === topic.subject_id);
          return {
            ...topic,
            subject_name: subject?.name ?? "No subject",
            subject_exam_date: subject?.exam_date ?? null,
            subject_color: subject?.color ?? "",
          };
        })
      ),
    [topics, subjects]
  );
  const dueForReview = ranked.filter((t) => t.score > REVIEW_FROM).length;

  if (!ranked.length) return <Empty mon="tock">Add topics to your subjects, and this shows which one to study first.</Empty>;

  return (
    <>
      <p className="text-body-lg">
        <strong>{dueForReview}</strong> {dueForReview === 1 ? "topic needs" : "topics need"} a review.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {CONFIDENCE.map(({ value, label }) => (
          <Pill key={value} kind={PILL[value]}>
            {label} {topics.filter((topic) => topic.confidence === value).length}
          </Pill>
        ))}
      </div>
      <h3 className="mt-6 font-title text-section">Study this first</h3>
      <ol className="mt-1">
        {(all ? ranked : ranked.slice(0, FIRST)).map((topic, i) => {
          const examIn = topic.subject_exam_date ? daysBetween(today, topic.subject_exam_date.slice(0, 10)) : -1;
          const studied = studiedText(topic.last_studied_at, now);
          const row = topics.find((t) => t.id === topic.id) ?? null;
          return (
            <li key={topic.id}>
              <button
                type="button"
                onClick={() => onEdit({ kind: "topic", row, subjectId: topic.subject_id })}
                className="flex min-h-[60px] w-full items-center gap-3 py-1.5 text-left"
              >
                <span className="w-7 shrink-0 text-right font-pixel text-pixel text-dim">{i + 1}</span>
                <span aria-hidden="true" className="h-9 w-2 shrink-0" style={{ backgroundColor: topic.subject_color }} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-row">{topic.name}</span>
                  <span className="block text-sub text-dim">
                    {[
                      topic.subject_name,
                      examIn >= 0 && `exam ${daysText(examIn).toLowerCase()}`,
                      studied ? `studied ${studied}` : "never studied",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
                <Pill kind={PILL[topic.confidence]}>{confidenceLabel(topic.confidence)}</Pill>
              </button>
            </li>
          );
        })}
      </ol>
      {ranked.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-[44px] font-pixel text-pixel text-dim underline underline-offset-4">
          {all ? "Show fewer" : `Show all ${ranked.length}`}
        </button>
      )}
    </>
  );
}
