"use client";

import { useState } from "react";
import { Chip, LoadState, Page, PageTop, Section } from "@/components/retro";
import { AssessmentsTab } from "@/components/study/AssessmentsTab";
import { AssignmentsTab } from "@/components/study/AssignmentsTab";
import { Deadlines } from "@/components/study/Deadlines";
import { RevisionTab } from "@/components/study/RevisionTab";
import { daysText, nextExam, studyDeadlines, weekMinutes } from "@/components/study/studyFacts";
import { StudySheet, type StudyEdit } from "@/components/study/StudySheet";
import { SubjectsTab } from "@/components/study/SubjectsTab";
import { dayKey } from "@/lib/dates";
import { useAssessments, useAssignments, useStudySessions, useSubjects, useTopics } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { durationText } from "@/lib/timeline";
import { useNow } from "@/lib/useNow";

type Tab = "subjects" | "revision" | "tests" | "assignments";
const TABS: { value: Tab; label: string }[] = [
  { value: "subjects", label: "Subjects" },
  { value: "revision", label: "Revision" },
  { value: "tests", label: "Tests" },
  { value: "assignments", label: "Assignments" },
];

export function StudyClient() {
  const { id: userId } = useUser();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("subjects");
  const [edit, setEdit] = useState<StudyEdit | null>(null);
  const subjectList = useSubjects(userId);
  const topicList = useTopics(userId);
  const sessionList = useStudySessions(userId);
  const assessmentList = useAssessments(userId);
  const assignmentList = useAssignments(userId);
  const { subjects } = subjectList;
  const { topics } = topicList;
  const { sessions } = sessionList;
  const { assessments } = assessmentList;
  const { assignments } = assignmentList;

  const today = dayKey(now);
  const exam = nextExam(subjects, today);
  const facts = [
    { value: durationText(weekMinutes(sessions, today)), label: "in 7 days" },
    {
      value: `${topics.filter((topic) => topic.confidence !== "not_started").length} of ${topics.length}`,
      label: "topics started",
    },
    ...(exam ? [{ value: daysText(exam.days), label: `${exam.name} exam` }] : []),
  ];

  return (
    <Page wide>
      <PageTop title="Study" back="/more" />
      <LoadState of={[subjectList, topicList, sessionList, assessmentList, assignmentList]} rows={6}>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-4">
          {subjects.length > 0 && (
            <div className="lg:order-2">
              <Deadlines
                userId={userId}
                deadlines={studyDeadlines(subjects, assessments, assignments, today)}
                subjects={subjects}
                now={now}
                onEdit={setEdit}
              />
              <Section>
                <dl className="flex gap-5 border-y-3 border-line py-3">
                  {facts.map((fact) => (
                    <div key={fact.label} className="flex min-w-0 flex-1 flex-col-reverse justify-end">
                      <dt className="line-clamp-2 break-words text-sub text-dim">{fact.label}</dt>
                      <dd className="font-pixel text-pixel-lg">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            </div>
          )}
          <Section className="min-w-0">
            <div role="group" aria-label="Show" className="mb-5 grid grid-cols-2 gap-3 p-[3px] sm:flex">
              {TABS.map(({ value, label }) => (
                <Chip key={value} pressed={tab === value} className="justify-center" onClick={() => setTab(value)}>
                  {label}
                </Chip>
              ))}
            </div>
            {tab === "subjects" && <SubjectsTab {...{ subjects, topics, sessions, now }} onEdit={setEdit} />}
            {tab === "revision" && <RevisionTab {...{ subjects, topics, now }} onEdit={setEdit} />}
            {tab === "tests" && <AssessmentsTab {...{ subjects, assessments, now }} onEdit={setEdit} />}
            {tab === "assignments" && <AssignmentsTab {...{ userId, subjects, assignments, now }} onEdit={setEdit} />}
          </Section>
        </div>
      </LoadState>
      <StudySheet {...{ userId, edit, subjects, topics }} onEdit={setEdit} onClose={() => setEdit(null)} />
    </Page>
  );
}
