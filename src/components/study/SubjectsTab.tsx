"use client";

import { useState } from "react";
import { Button, Empty } from "@/components/retro";
import type { StudySession, Subject, Topic } from "@/lib/queries";
import { SubjectCard } from "./SubjectCard";
import type { OpenEdit } from "./StudySheet";

interface SubjectsTabProps {
  subjects: Subject[];
  topics: Topic[];
  sessions: StudySession[];
  now: Date;
  onEdit: OpenEdit;
}

export function SubjectsTab({ subjects, topics, sessions, now, onEdit }: SubjectsTabProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const add = (
    <Button variant="main" icon="plus" onClick={() => onEdit({ kind: "subject", row: null })}>
      Add subject
    </Button>
  );
  if (!subjects.length) {
    return (
      <Empty mon="tock" action={add}>
        Add a subject to plan its topics, tests and assignments.
      </Empty>
    );
  }
  return (
    <div className="space-y-4 p-[3px]">
      {subjects.map((subject) => (
        <SubjectCard
          key={subject.id}
          subject={subject}
          topics={topics.filter((topic) => topic.subject_id === subject.id)}
          sessions={sessions.filter((session) => session.subject_id === subject.id)}
          now={now}
          open={openId === subject.id}
          onOpen={(open) => setOpenId(open ? subject.id : null)}
          onEdit={onEdit}
        />
      ))}
      {add}
    </div>
  );
}
