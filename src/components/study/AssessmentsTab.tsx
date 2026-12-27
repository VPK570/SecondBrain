"use client";

import { Button, Empty, Pill, Row, Section } from "@/components/retro";
import { dayKey } from "@/lib/dates";
import type { Assessment, Subject } from "@/lib/queries";
import { daysBetween } from "@/lib/timeline";
import { typeLabel } from "./AssessmentForm";
import { DaysLeft } from "./Deadlines";
import { averageScore, dateText, scoreOf } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";

interface AssessmentsTabProps {
  subjects: Subject[];
  assessments: Assessment[];
  now: Date;
  onEdit: OpenEdit;
}

export function AssessmentsTab({ subjects, assessments, now, onEdit }: AssessmentsTabProps) {
  const today = dayKey(now);
  const byDate = (a: Assessment, b: Assessment) => a.date.localeCompare(b.date);
  const coming = assessments.filter((a) => a.date.slice(0, 10) >= today).sort(byDate);
  const past = assessments.filter((a) => a.date.slice(0, 10) < today).sort((a, b) => byDate(b, a));
  const average = averageScore(past);
  const add = (
    <Button variant="main" icon="plus" disabled={!subjects.length} onClick={() => onEdit({ kind: "assessment", row: null })}>
      Add test
    </Button>
  );

  if (!assessments.length) {
    return (
      <Empty mon="tock" action={add}>
        {subjects.length ? "Add a quiz, test or exam and see how long you have." : "Add a subject first, then its tests."}
      </Empty>
    );
  }

  const row = (a: Assessment) => {
    const score = scoreOf(a);
    const days = daysBetween(today, a.date.slice(0, 10));
    const subject = subjects.find((s) => s.id === a.subject_id)?.name;
    return (
      <Row
        key={a.id}
        kind="event"
        title={a.title}
        sub={[typeLabel(a.type), subject, Math.abs(days) > 1 && dateText(a.date, now)].filter(Boolean).join(", ")}
        at={score !== null ? `${score}%` : days < 0 ? "Add marks" : <DaysLeft days={days} />}
        onOpen={() => onEdit({ kind: "assessment", row: a })}
      />
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 p-[3px]">
        {add}
        {average !== null && <Pill kind="event">Average {average}%</Pill>}
      </div>
      {coming.length > 0 && (
        <Section title="Coming up" className="!px-0">
          {coming.map(row)}
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Past" className="!px-0">
          {past.map(row)}
        </Section>
      )}
    </>
  );
}
