import { dayKey } from "@/lib/dates";
import { daysBetween } from "@/lib/timeline";

export interface TopicWithMeta {
  id: string;
  name: string;
  confidence: "not_started" | "weak" | "medium" | "strong";
  last_studied_at: string | null;
  subject_id: string;
  subject_name: string;
  subject_exam_date: string | null;
  subject_color: string;
  parent_id: string | null;
}

const CONFIDENCE_WEIGHT: Record<string, number> = {
  not_started: 0,
  weak: 1,
  medium: 2,
  strong: 3,
};

/** Without an exam ahead, a topic is as urgent as with one this many days away. */
const NO_EXAM_DAYS = 90;
/** Waiting longer than this adds nothing. */
const LONGEST_WAIT = 90;

/** A score above this needs a review: without an exam, weak topics after 1 week, medium after 2, strong after 3. */
export const REVIEW_FROM = 0.01;

/** Higher is more urgent: a near exam, low confidence, and a long time since it was studied. */
export function computePriorityScore(topic: TopicWithMeta, now: Date): number {
  const examIn = topic.subject_exam_date ? daysBetween(dayKey(now), topic.subject_exam_date.slice(0, 10)) : -1;
  // An exam that is over adds nothing. One today still counts.
  const urgency = 1 / (examIn < 0 ? NO_EXAM_DAYS : Math.max(0.5, examIn));
  const confidenceInv = 1 / (CONFIDENCE_WEIGHT[topic.confidence] + 0.1);
  const waited = topic.last_studied_at
    ? Math.min(Math.max(0, (now.getTime() - new Date(topic.last_studied_at).getTime()) / 86400000), LONGEST_WAIT)
    : LONGEST_WAIT + 1; // never studied comes before everything that was

  return urgency * confidenceInv * (waited / 7);
}

export function getTopicsByPriority(
  topics: TopicWithMeta[],
  limit?: number
): (TopicWithMeta & { score: number })[] {
  const now = new Date();
  const scored = topics.map((t) => ({ ...t, score: computePriorityScore(t, now) }));
  scored.sort((a, b) => b.score - a.score);
  return limit ? scored.slice(0, limit) : scored;
}

export function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const diff =
    (new Date(dateStr).getTime() - Date.now()) / 86400000;
  return Math.ceil(diff);
}
