"use client";

import { useState } from "react";
import clsx from "clsx";
import { Row, Section } from "@/components/retro";
import { finishAssignment } from "@/lib/dayActions";
import type { Subject } from "@/lib/queries";
import { typeLabel } from "./AssessmentForm";
import { dateText, daysText, type Deadline } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";

const FIRST = 4;

/** "2 days late" in red, everything else in the row's own colour. */
export function DaysLeft({ days }: { days: number }) {
  return <span className={clsx(days < 0 && "text-late")}>{daysText(days)}</span>;
}

interface DeadlinesProps {
  userId: string;
  deadlines: Deadline[];
  subjects: Subject[];
  now: Date;
  onEdit: OpenEdit;
}

/** What is due next, across all subjects. */
export function Deadlines({ userId, deadlines, subjects, now, onEdit }: DeadlinesProps) {
  const [all, setAll] = useState(false);
  const late = deadlines.some((deadline) => deadline.days < 0);

  function open({ assignment, assessment, subjectId }: Deadline) {
    if (assignment) onEdit({ kind: "assignment", row: assignment });
    else if (assessment) onEdit({ kind: "assessment", row: assessment });
    else onEdit({ kind: "subject", row: subjects.find((subject) => subject.id === subjectId) ?? null });
  }

  return (
    <Section title="Deadlines" tone={late ? "late" : undefined}>
      {deadlines.length === 0 && <p className="py-2 text-body-lg text-dim">Nothing is due.</p>}
      {(all ? deadlines : deadlines.slice(0, FIRST)).map((deadline) => {
        const { assignment, assessment } = deadline;
        const what = assignment ? "Assignment" : assessment ? typeLabel(assessment.type) : dateText(deadline.day, now);
        return (
          <Row
            key={deadline.key}
            kind={assignment ? "task" : "event"}
            title={deadline.title}
            sub={[what, deadline.subject].filter(Boolean).join(", ")}
            at={<DaysLeft days={deadline.days} />}
            onToggle={assignment ? () => void finishAssignment(userId, assignment) : undefined}
            onOpen={() => open(deadline)}
          />
        );
      })}
      {deadlines.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-[44px] font-pixel text-pixel text-dim underline underline-offset-4">
          {all ? "Show fewer" : `Show all ${deadlines.length}`}
        </button>
      )}
    </Section>
  );
}
