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

export function computePriorityScore(topic: TopicWithMeta, now: Date): number {
  const daysUntilExam = topic.subject_exam_date
    ? Math.max(
        (new Date(topic.subject_exam_date).getTime() - now.getTime()) / 86400000,
        0.5
      )
    : 90;

  const daysSinceReview = topic.last_studied_at
    ? Math.max(
        (now.getTime() - new Date(topic.last_studied_at).getTime()) / 86400000,
        0.5
      )
    : 90;

  const urgency = 1 / daysUntilExam;
  const confidenceInv = 1 / (CONFIDENCE_WEIGHT[topic.confidence] + 0.1);
  const recency = 1 / daysSinceReview;

  return urgency * confidenceInv * recency;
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
