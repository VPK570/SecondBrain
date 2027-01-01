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
  // Exam dates are calendar days. Keep today's exam urgent until local midnight.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysUntilExam = topic.subject_exam_date
    ? (Date.parse(topic.subject_exam_date.slice(0, 10)) - today) / 86400000
    : NaN;
  const urgency = daysUntilExam >= 0 ? 1 / Math.max(0.5, daysUntilExam) : 1 / 90;
  const confidenceInv = 1 / (CONFIDENCE_WEIGHT[topic.confidence] + 0.1);
  const elapsed = topic.last_studied_at
    ? Math.max(0, (now.getTime() - Date.parse(topic.last_studied_at)) / 86400000)
    : Infinity;
  // Rise from 0 to 1 over a week and approach 2 for long gaps.
  const recency = 2 - 14 / (7 + elapsed);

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
