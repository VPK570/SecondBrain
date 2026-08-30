"use client";

import { useState, useMemo } from "react";
import {
  BookOpen,
  TrendingUp,
  ClipboardList,
  FileText,
  Clock,
} from "lucide-react";
import {
  useSubjects,
  useTopics,
  useStudySessions,
  useAssessments,
  useAssignments,
  type Subject,
  type Topic,
  type StudySession,
  type Assessment,
  type Assignment,
} from "@/lib/queries";
import { daysUntil } from "@/lib/smartRevision";
import { SubjectsTab } from "@/components/study/SubjectsTab";
import { RevisionTab } from "@/components/study/RevisionTab";
import { AssessmentsTab } from "@/components/study/AssessmentsTab";
import { AssignmentsTab } from "@/components/study/AssignmentsTab";

interface StudyClientProps {
  userId: string;
  initialSubjects: Subject[];
  initialTopics: Topic[];
  initialSessions: StudySession[];
  initialAssessments: Assessment[];
  initialAssignments: Assignment[];
}

type Tab = "subjects" | "revision" | "assessments" | "assignments";

const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
  { key: "subjects", label: "Subjects", icon: BookOpen },
  { key: "revision", label: "Revision", icon: TrendingUp },
  { key: "assessments", label: "Assessments", icon: ClipboardList },
  { key: "assignments", label: "Assignments", icon: FileText },
];

export function StudyClient({
  userId,
  initialSubjects,
  initialTopics,
  initialSessions,
  initialAssessments,
  initialAssignments,
}: StudyClientProps) {
  const [tab, setTab] = useState<Tab>("subjects");
  const { subjects, mutate: mutateSubjects } = useSubjects(userId, initialSubjects);
  const { topics, mutate: mutateTopics } = useTopics(userId, initialTopics);
  const { sessions, mutate: mutateSessions } = useStudySessions(userId, initialSessions);
  const { assessments, mutate: mutateAssessments } = useAssessments(userId, initialAssessments);
  const { assignments, mutate: mutateAssignments } = useAssignments(userId, initialAssignments);

  // KPI calculations
  const thisWeekHours = useMemo(() => {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().split("T")[0];
    return sessions
      .filter((s) => s.date >= weekAgoStr)
      .reduce((sum, s) => sum + s.duration_minutes, 0) / 60;
  }, [sessions]);

  const nearestExam = useMemo(() => {
    const future = subjects
      .filter((s) => s.exam_date)
      .map((s) => ({ name: s.name, days: daysUntil(s.exam_date!) }))
      .filter((e) => e.days !== null && e.days >= 0)
      .sort((a, b) => a.days! - b.days!);
    return future[0] ?? null;
  }, [subjects]);

  const topicsForUser = topics; // all topics belong to this user
  const totalTopics = topicsForUser.length;
  const studiedTopics = topicsForUser.filter(
    (t) => t.confidence !== "not_started"
  ).length;

  const assignmentsDueSoon = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    return assignments.filter((a) => a.status !== "done" && a.due_date >= today).length;
  }, [assignments]);

  const kpis = [
    {
      icon: Clock,
      value: thisWeekHours.toFixed(1),
      label: "Hours This Week",
    },
    {
      icon: TrendingUp,
      value: `${studiedTopics}/${totalTopics}`,
      label: "Topics Covered",
    },
    {
      icon: BookOpen,
      value: nearestExam ? `${nearestExam.days}d` : "—",
      label: nearestExam ? `Next: ${nearestExam.name}` : "No Exam Set",
    },
    {
      icon: FileText,
      value: assignmentsDueSoon,
      label: "Assignments Due",
    },
  ];

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-end justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            Study Tracker
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            {subjects.length > 0
              ? `${subjects.length} subject${subjects.length !== 1 ? "s" : ""} · ${topicsForUser.length} topics`
              : "Add your first subject to get started"}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter mb-lg">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="surface-1 rounded-lg p-md transition-all duration-200"
          >
            <div className="flex items-center justify-between mb-sm">
              <kpi.icon className="w-5 h-5 text-muted-foreground" />
            </div>
            <span className="font-headline-lg text-headline-lg text-foreground font-semibold tracking-tight">
              {kpi.value}
            </span>
            <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
              {kpi.label}
            </span>
          </div>
        ))}
      </div>

      {/* Tab Bar */}
      <div className="flex gap-xs mb-lg border-b border-outline-variant overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-sm px-md py-sm font-body-md text-body-md whitespace-nowrap border-b-2 transition-colors ${
              tab === t.key
                ? "border-primary-container text-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "subjects" && (
        <SubjectsTab
          userId={userId}
          subjects={subjects}
          topics={topicsForUser}
          sessions={sessions}
          mutateSubjects={mutateSubjects}
          mutateTopics={mutateTopics}
          mutateSessions={mutateSessions}
        />
      )}
      {tab === "revision" && (
        <RevisionTab
          subjects={subjects}
          topics={topicsForUser}
          sessions={sessions}
        />
      )}
      {tab === "assessments" && (
        <AssessmentsTab
          userId={userId}
          subjects={subjects}
          assessments={assessments}
          mutateAssessments={mutateAssessments}
        />
      )}
      {tab === "assignments" && (
        <AssignmentsTab
          userId={userId}
          subjects={subjects}
          assignments={assignments}
          mutateAssignments={mutateAssignments}
        />
      )}
    </div>
  );
}
