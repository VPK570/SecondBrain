import { describe, expect, it } from "vitest";
import { computePriorityScore, REVIEW_FROM, type TopicWithMeta } from "./smartRevision";

const NOW = new Date(2026, 2, 10, 15, 0);

function score(confidence: TopicWithMeta["confidence"], studiedDaysAgo: number | null, exam: string | null = null) {
  return computePriorityScore(
    {
      id: "t",
      name: "Optics",
      confidence,
      last_studied_at: studiedDaysAgo === null ? null : new Date(NOW.getTime() - studiedDaysAgo * 86400000).toISOString(),
      subject_id: "s",
      subject_name: "Physics",
      subject_exam_date: exam,
      subject_color: "",
      parent_id: null,
    },
    NOW
  );
}

describe("computePriorityScore", () => {
  it("rises the longer a topic waits, and never studied comes first", () => {
    const waits = [0, 1, 7, 30, 89, null].map((days) => score("medium", days));
    expect(waits).toEqual(waits.slice().sort((a, b) => a - b));
    expect(new Set(waits).size).toBe(waits.length);
    expect(score("medium", null)).toBeGreaterThan(score("medium", 400));
  });

  it("ignores an exam that is over", () => {
    expect(score("weak", 5, "2026-03-09")).toBe(score("weak", 5));
    expect(score("weak", 5, "2026-03-09")).toBeLessThan(score("weak", 5, "2026-03-20"));
  });

  it("counts an exam today as the most urgent", () => {
    expect(score("weak", 5, "2026-03-10")).toBeGreaterThan(score("weak", 5, "2026-03-11"));
  });

  it("asks for a review after one, two and three weeks without an exam", () => {
    const due = (confidence: TopicWithMeta["confidence"], days: number) => score(confidence, days) > REVIEW_FROM;
    expect([due("weak", 6), due("weak", 7)]).toEqual([false, true]);
    expect([due("medium", 13), due("medium", 14)]).toEqual([false, true]);
    expect([due("strong", 19), due("strong", 21)]).toEqual([false, true]);
  });

  it("asks sooner when the exam is near, but not for what was studied just now", () => {
    expect(score("strong", 2, "2026-03-17")).toBeGreaterThan(REVIEW_FROM);
    expect(score("weak", 0, "2026-03-11")).toBeLessThan(REVIEW_FROM);
  });
});
