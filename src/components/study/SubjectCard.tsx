"use client";

import { Button, Icon, IconButton } from "@/components/retro";
import { dayKey } from "@/lib/dates";
import type { StudySession, Subject, Topic } from "@/lib/queries";
import { daysBetween, durationText } from "@/lib/timeline";
import { SessionHistory } from "./SessionHistory";
import { daysText } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";
import { TopicTree } from "./TopicTree";

interface SubjectCardProps {
  subject: Subject;
  /** Only this subject's topics and sessions. */
  topics: Topic[];
  sessions: StudySession[];
  now: Date;
  open: boolean;
  onOpen: (open: boolean) => void;
  onEdit: OpenEdit;
}

export function SubjectCard({ subject, topics, sessions, now, open, onOpen, onEdit }: SubjectCardProps) {
  const started = topics.filter((topic) => topic.confidence !== "not_started").length;
  const minutes = sessions.reduce((sum, session) => sum + session.duration_minutes, 0);
  const examIn = subject.exam_date ? daysBetween(dayKey(now), subject.exam_date.slice(0, 10)) : -1;
  const facts = [
    examIn >= 0 && `Exam ${daysText(examIn).toLowerCase()}`,
    topics.length ? `${started} of ${topics.length} topics started` : "No topics yet",
    minutes > 0 && `${durationText(minutes)} studied`,
  ].filter(Boolean);
  const bodyId = `subject-${subject.id}`;

  return (
    <article className="pixel-box bg-panel">
      <div className="flex items-center gap-1 pr-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onOpen(!open)}
          className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left"
        >
          <span aria-hidden="true" className="w-2.5 shrink-0 self-stretch" style={{ backgroundColor: subject.color }} />
          <span className="min-w-0 flex-1">
            <span className="block break-words font-title text-card">{subject.name}</span>
            <span className="mt-1 block text-sub text-dim">{facts.join(", ")}</span>
          </span>
          <Icon name={open ? "down" : "right"} size={20} className="text-dim" />
        </button>
        <IconButton icon="edit" label={`Change ${subject.name}`} onClick={() => onEdit({ kind: "subject", row: subject })} />
      </div>
      {topics.length > 0 && (
        <div aria-hidden="true" className="px-3 pb-3">
          <div className="h-2.5 bg-bg">
            <div className="h-full" style={{ width: `${(started / topics.length) * 100}%`, backgroundColor: subject.color }} />
          </div>
        </div>
      )}
      {open && (
        <div id={bodyId} className="border-t-3 border-line px-3 pb-4 pt-2">
          <TopicTree topics={topics} now={now} onEdit={onEdit} />
          <div className="mx-[3px] mt-3 flex flex-wrap gap-3">
            <Button icon="plus" onClick={() => onEdit({ kind: "topic", row: null, subjectId: subject.id })}>
              Add topic
            </Button>
            <Button icon="clock" onClick={() => onEdit({ kind: "time", row: null, subjectId: subject.id })}>
              Log study time
            </Button>
          </div>
          <SessionHistory sessions={sessions} now={now} onEdit={onEdit} />
        </div>
      )}
    </article>
  );
}
