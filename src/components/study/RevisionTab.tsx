"use client";

import { useMemo } from "react";
import { TrendingUp, Clock, AlertTriangle } from "lucide-react";
import type { Subject, Topic, StudySession } from "@/lib/queries";
import {
  getTopicsByPriority,
  daysUntil,
  type TopicWithMeta,
} from "@/lib/smartRevision";

interface RevisionTabProps {
  subjects: Subject[];
  topics: Topic[];
  sessions: StudySession[];
}

const CONFIDENCE_BADGES: Record<string, string> = {
  not_started: "text-muted-foreground bg-surface-container-high",
  weak: "text-destructive bg-destructive/10",
  medium: "text-yellow-500 bg-yellow-500/10",
  strong: "text-primary-container bg-primary-container/10",
};

export function RevisionTab({ subjects, topics, sessions }: RevisionTabProps) {
  const subjectMap = useMemo(
    () => Object.fromEntries(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const topicsWithMeta: TopicWithMeta[] = useMemo(
    () =>
      topics.map((t) => {
        const subject = subjectMap[t.subject_id];
        return {
          ...t,
          subject_name: subject?.name ?? "Unknown",
          subject_exam_date: subject?.exam_date ?? null,
          subject_color: subject?.color ?? "#6750A4",
        };
      }),
    [topics, subjectMap]
  );

  const ranked = useMemo(() => getTopicsByPriority(topicsWithMeta), [topicsWithMeta]);

  const thisWeekHours = useMemo(() => {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().split("T")[0];
    return (
      sessions
        .filter((s) => s.date >= weekAgoStr)
        .reduce((sum, s) => sum + s.duration_minutes, 0) / 60
    );
  }, [sessions]);

  const dueForReview = ranked.filter((t) => t.score > 0.01).length;

  const nearestExam = useMemo(() => {
    const future = subjects
      .filter((s) => s.exam_date)
      .map((s) => ({
        name: s.name,
        days: daysUntil(s.exam_date!),
        color: s.color,
      }))
      .filter((e) => e.days !== null && e.days >= 0)
      .sort((a, b) => a.days! - b.days!);
    return future[0] ?? null;
  }, [subjects]);

  const confidenceBreakdown = useMemo(() => {
    const counts = { not_started: 0, weak: 0, medium: 0, strong: 0 };
    for (const t of topics) {
      counts[t.confidence as keyof typeof counts]++;
    }
    return counts;
  }, [topics]);

  return (
    <div className="flex flex-col gap-gutter">
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter">
        <div className="surface-1 rounded-lg p-md">
          <Clock className="w-5 h-5 text-muted-foreground mb-sm" />
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold">
            {thisWeekHours.toFixed(1)}h
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
            Hours this week
          </span>
        </div>
        <div className="surface-1 rounded-lg p-md">
          <TrendingUp className="w-5 h-5 text-muted-foreground mb-sm" />
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold">
            {dueForReview}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
            Topics need review
          </span>
        </div>
        {nearestExam && (
          <div
            className={`surface-1 rounded-lg p-md ${
              nearestExam.days! <= 7 ? "border border-destructive/30" : ""
            }`}
          >
            <AlertTriangle
              className={`w-5 h-5 mb-sm ${
                nearestExam.days! <= 7 ? "text-destructive" : "text-muted-foreground"
              }`}
            />
            <span className="font-headline-lg text-headline-lg text-foreground font-semibold">
              {nearestExam.days}d
            </span>
            <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
              {nearestExam.name}
            </span>
          </div>
        )}
      </div>

      {/* Confidence breakdown */}
      {topics.length > 0 && (
        <div className="surface-1 rounded-lg p-md">
          <h3 className="font-headline-md text-headline-md text-foreground font-medium mb-sm">
            Confidence Breakdown
          </h3>
          <div className="flex gap-sm flex-wrap">
            {Object.entries(confidenceBreakdown).map(([key, count]) => (
              <div
                key={key}
                className={`px-sm py-xs rounded font-label-md text-label-md ${CONFIDENCE_BADGES[key]}`}
              >
                {key.replace("_", " ")}: {count}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Priority list */}
      <div className="surface-1 rounded-lg overflow-hidden">
        <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
          <h3 className="font-headline-md text-headline-md text-foreground font-medium">
            What to Study Now
          </h3>
        </div>
        {ranked.length === 0 ? (
          <div className="px-md py-lg text-center">
            <p className="text-muted-foreground font-body-md text-body-md">
              Add subjects and topics to see revision priorities.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/50">
            {ranked.map((topic, i) => (
              <div
                key={topic.id}
                className="flex items-center gap-sm px-md py-sm hover:bg-surface-container-high transition-colors"
              >
                <span className="font-mono text-mono text-[10px] text-muted-foreground w-5 text-right">
                  {i + 1}
                </span>
                <div
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: topic.subject_color }}
                />
                <div className="flex-1 min-w-0">
                  <p className="font-body-md text-body-md text-foreground truncate">
                    {topic.name}
                  </p>
                  <p className="font-label-md text-label-md text-muted-foreground truncate">
                    {topic.subject_name}
                  </p>
                </div>
                <span
                  className={`font-label-md text-label-md px-xs py-[2px] rounded ${CONFIDENCE_BADGES[topic.confidence]}`}
                >
                  {topic.confidence.replace("_", " ")}
                </span>
                {topic.last_studied_at && (
                  <span className="font-label-md text-label-md text-muted-foreground">
                    {Math.floor(
                      (Date.now() -
                        new Date(topic.last_studied_at).getTime()) /
                        86400000
                    )}
                    d ago
                  </span>
                )}
                {topic.subject_exam_date && (
                  <span className="font-label-md text-label-md text-muted-foreground">
                    {daysUntil(topic.subject_exam_date)}d to exam
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
