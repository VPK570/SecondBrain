"use client";

import { useState } from "react";
import { IconButton } from "@/components/retro";
import type { Topic } from "@/lib/queries";
import { studiedText, topicLines } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";
import { confidenceLabel } from "./TopicForm";

/** Deeper ones stay at this level, so their names keep some room on a phone. */
const MAX_INDENT = 4;

interface TopicTreeProps {
  /** The topics of one subject. */
  topics: Topic[];
  now: Date;
  onEdit: OpenEdit;
}

export function TopicTree({ topics, now, onEdit }: TopicTreeProps) {
  const [openIds, setOpenIds] = useState<string[]>([]);
  const isOpen = (id: string) => openIds.indexOf(id) >= 0;

  return (
    <ul>
      {topicLines(topics, isOpen).map(({ topic, depth, children }) => {
        const studied = studiedText(topic.last_studied_at, now);
        const edit = () => onEdit({ kind: "topic", row: topic, subjectId: topic.subject_id });
        return (
          <li key={topic.id} className="flex items-center" style={{ paddingLeft: Math.min(depth, MAX_INDENT) * 16 }}>
            {children > 0 ? (
              <IconButton
                icon={isOpen(topic.id) ? "down" : "right"}
                label={`${isOpen(topic.id) ? "Hide" : "Show"} what is under ${topic.name}`}
                aria-expanded={isOpen(topic.id)}
                className="-ml-2.5"
                onClick={() => setOpenIds(isOpen(topic.id) ? openIds.filter((id) => id !== topic.id) : openIds.concat(topic.id))}
              />
            ) : (
              <span aria-hidden="true" className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center">
                <span className="h-2 w-2 bg-line" />
              </span>
            )}
            <button type="button" onClick={edit} className="min-h-[52px] min-w-0 flex-1 py-1.5 text-left">
              <span className="block break-words text-row">{topic.name}</span>
              <span className="block text-sub text-dim">
                {confidenceLabel(topic.confidence)}
                {studied && `, studied ${studied}`}
              </span>
            </button>
            <IconButton icon="edit" label={`Change ${topic.name}`} className="-mr-2" onClick={edit} />
          </li>
        );
      })}
    </ul>
  );
}
