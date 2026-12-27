"use client";

import { useRef } from "react";
import { Sheet } from "@/components/retro";
import type { Assessment, Assignment, StudySession, Subject, Topic } from "@/lib/queries";
import { AssessmentForm } from "./AssessmentForm";
import { AssignmentForm } from "./AssignmentForm";
import { SubjectForm } from "./SubjectForm";
import { TimeForm } from "./TimeForm";
import { TopicForm } from "./TopicForm";

/** What the sheet is adding or changing. A null row adds a new one. */
export type StudyEdit =
  | { kind: "subject"; row: Subject | null }
  | { kind: "topic"; row: Topic | null; subjectId: string; parent?: Topic }
  | { kind: "time"; row: StudySession | null; subjectId: string; topicId?: string }
  | { kind: "assessment"; row: Assessment | null }
  | { kind: "assignment"; row: Assignment | null };

export type OpenEdit = (edit: StudyEdit) => void;

const TITLES: Record<StudyEdit["kind"], [string, string]> = {
  subject: ["New subject", "Subject"],
  topic: ["New topic", "Topic"],
  time: ["Log study time", "Study time"],
  assessment: ["New test", "Test"],
  assignment: ["New assignment", "Assignment"],
};

interface StudySheetProps {
  userId: string;
  edit: StudyEdit | null;
  onEdit: OpenEdit;
  onClose: () => void;
  subjects: Subject[];
  topics: Topic[];
}

/** The one sheet of the Study page. Every form opens in it. */
export function StudySheet({ userId, edit, onEdit, onClose, subjects, topics }: StudySheetProps) {
  // While it slides away it still says what it was for.
  const title = useRef("Study");
  if (edit) title.current = TITLES[edit.kind][edit.row ? 1 : 0];
  return (
    <Sheet open={edit !== null} onClose={onClose} title={title.current}>
      {edit && <Form key={`${edit.kind}:${edit.row?.id ?? "new"}`} {...{ userId, edit, onEdit, onClose, subjects, topics }} />}
    </Sheet>
  );
}

function Form({ userId, edit, onEdit, onClose, subjects, topics }: StudySheetProps & { edit: StudyEdit }) {
  switch (edit.kind) {
    case "subject":
      return <SubjectForm userId={userId} subject={edit.row} onClose={onClose} />;
    case "topic":
      return (
        <TopicForm
          userId={userId}
          subjectId={edit.subjectId}
          // The live row, so a tapped confidence shows at once.
          topic={edit.row && (topics.find((topic) => topic.id === edit.row!.id) ?? edit.row)}
          parent={edit.parent ?? null}
          onClose={onClose}
          onLogTime={(topic) => onEdit({ kind: "time", row: null, subjectId: topic.subject_id, topicId: topic.id })}
          onAddUnder={(parent) => onEdit({ kind: "topic", row: null, subjectId: parent.subject_id, parent })}
        />
      );
    case "time":
      return (
        <TimeForm
          userId={userId}
          subjectId={edit.subjectId}
          session={edit.row}
          topics={topics.filter((topic) => topic.subject_id === edit.subjectId)}
          topicId={edit.topicId ?? null}
          onClose={onClose}
        />
      );
    case "assessment":
      return <AssessmentForm userId={userId} subjects={subjects} assessment={edit.row} onClose={onClose} />;
    case "assignment":
      return <AssignmentForm userId={userId} subjects={subjects} assignment={edit.row} onClose={onClose} />;
  }
}
