import { describe, expect, it, vi } from "vitest";
import type { Assessment, Assignment, StudySession, Subject, Topic } from "@/lib/queries";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import {
  averageScore,
  daysText,
  isWholeDay,
  nextExam,
  scoreOf,
  studiedText,
  studyDeadlines,
  topicLines,
  weekMinutes,
  withSubtopics,
} from "./studyFacts";

const TODAY = "2026-12-28";
const subject = (id: string, exam_date: string | null = null): Subject => ({ id, name: id.toUpperCase(), exam_date, color: "" });
const test = (id: string, subject_id: string, date: string, got: number | null = null, max: number | null = null): Assessment => ({
  id, subject_id, title: id, type: "quiz", date, obtained_marks: got, max_marks: max, notes: null,
});
const work = (id: string, due_date: string, status = "todo"): Assignment => ({ id, subject_id: "os", title: id, due_date, status, priority: "medium" });
const topic = (id: string, parent_id: string | null = null, created_at = id): Topic => ({
  id, subject_id: "os", name: id, parent_id, confidence: "weak", last_studied_at: null, created_at,
});

describe("studyDeadlines", () => {
  it("puts late work first and leaves out what is finished or over", () => {
    const found = studyDeadlines(
      [subject("os", "2027-01-06"), subject("db", "2026-12-01")],
      [test("quiz", "db", TODAY), test("old", "os", "2026-12-27")],
      [work("lab", "2026-12-26"), work("done", "2026-12-29", "done"), work("essay", "2026-12-29")],
      TODAY
    );
    expect(found.map((d) => [d.title, d.days, d.type])).toEqual([
      ["lab", -2, "assignment"],
      ["quiz", 0, "test"],
      ["essay", 1, "assignment"],
      ["OS exam", 9, "exam"],
    ]);
  });

  it("shows an exam once when it is also entered as a test", () => {
    const found = studyDeadlines([subject("os", "2027-01-06")], [test("final", "os", "2027-01-06")], [], TODAY);
    expect(found.map((d) => d.title)).toEqual(["final"]);
  });
});

describe("words and numbers", () => {
  it("counts days in words", () => {
    expect([0, 1, 9, -1, -3].map(daysText)).toEqual(["Today", "Tomorrow", "In 9 days", "1 day late", "3 days late"]);
  });

  it("finds the next exam", () => {
    expect(nextExam([subject("a", "2026-12-20"), subject("b", "2027-02-01"), subject("c", TODAY)], TODAY)).toEqual({ name: "C", days: 0 });
    expect(nextExam([subject("a")], TODAY)).toBeNull();
  });

  it("adds up seven days", () => {
    const session = (date: string, duration_minutes: number): StudySession => ({ id: date, subject_id: "os", duration_minutes, notes: null, date });
    expect(weekMinutes([session(TODAY, 30), session("2026-12-22", 45), session("2026-12-21", 60), session("2026-12-30", 5)], TODAY)).toBe(75);
  });

  it("needs both marks for a score", () => {
    expect(scoreOf({ obtained_marks: 17, max_marks: 20 })).toBe(85);
    expect(scoreOf({ obtained_marks: 0, max_marks: 20 })).toBe(0);
    expect(scoreOf({ obtained_marks: 5, max_marks: null })).toBeNull();
    expect(scoreOf({ obtained_marks: 5, max_marks: 0 })).toBeNull();
    expect(averageScore([test("a", "os", TODAY, 10, 20), test("b", "os", TODAY, 20, 20), test("c", "os", TODAY)])).toBe(75);
    expect(averageScore([])).toBeNull();
  });

  it("says when a topic was studied", () => {
    const now = new Date(2026, 11, 28, 0, 30);
    expect(studiedText(new Date(2026, 11, 27, 23, 50).toISOString(), now)).toBe("yesterday");
    expect(studiedText(null, now)).toBeNull();
  });

  it("waits for a whole date", () => {
    expect(["2026-12-28", "", "0002-12-28", "2026-12"].map(isWholeDay)).toEqual([true, false, false, false]);
  });
});

describe("the topic tree", () => {
  const topics = [topic("3"), topic("1"), topic("2", "1"), topic("2a", "2"), topic("lost", "gone")];
  it("lists open branches in order", () => {
    const show = (open: string[]) => topicLines(topics, (id) => open.indexOf(id) >= 0).map((l) => `${l.depth}${l.topic.id}`);
    expect(show([])).toEqual(["01", "03", "0lost"]);
    expect(show(["1", "2"])).toEqual(["01", "12", "22a", "03", "0lost"]);
  });

  it("knows everything below a topic", () => {
    expect(withSubtopics(topics, "1")).toEqual(["1", "2", "2a"]);
  });
});
