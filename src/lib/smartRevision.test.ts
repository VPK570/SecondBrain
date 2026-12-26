import { expect, it } from "vitest";
import { computePriorityScore, type TopicWithMeta } from "./smartRevision";

const now = new Date(2026, 4, 10, 14);
const topic: TopicWithMeta = {
  id: "a", name: "Topic", confidence: "weak", last_studied_at: null,
  subject_id: "s", subject_name: "Subject", subject_color: "red",
  subject_exam_date: null, parent_id: null,
};
const score = (changes: Partial<TopicWithMeta>) => computePriorityScore({ ...topic, ...changes }, now);

it("raises priority with time since review and puts unstudied topics first", () => {
  const after = (days: number) => score({
    last_studied_at: new Date(now.getTime() - days * 86400000).toISOString(),
  });
  expect(after(0)).toBeLessThan(0.01);
  expect(after(1)).toBeLessThan(after(7));
  expect(after(7)).toBeGreaterThan(0.01);
  expect(after(7)).toBeLessThan(after(120));
  expect(after(120)).toBeLessThan(score({}));
});

it("ignores past exams and keeps today's exam urgent", () => {
  const exam = (day: string) => score({ subject_exam_date: day });
  expect(exam("2026-05-09")).toBe(score({}));
  expect(exam("2026-05-11")).toBeGreaterThan(score({}));
  expect(exam("2026-05-10")).toBeGreaterThan(exam("2026-05-11"));
});
