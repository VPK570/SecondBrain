// What the Study page works out from its lists. Pure: no React, no database.
// Days are "YYYY-MM-DD", and `today` is the day it is here, not in London.

import { dayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import type { Assessment, Assignment, StudySession, Subject, Topic } from "@/lib/queries";
import { dayName, dayInText } from "@/lib/taskWhen";
import { daysBetween } from "@/lib/timeline";

const day = (value: string) => value.slice(0, 10);

export interface Deadline {
  key: string;
  title: string;
  subject: string | null;
  /** Below 0 is late. */
  days: number;
  day: string;
  type: "assignment" | "test" | "exam";
  assignment?: Assignment;
  assessment?: Assessment;
  subjectId: string;
}

/** Open assignments, coming tests and coming exams, soonest first. Late assignments stay on top until they are done. */
export function studyDeadlines(
  subjects: Subject[],
  assessments: Assessment[],
  assignments: Assignment[],
  today: string
): Deadline[] {
  const nameOf = (id: string) => subjects.find((s) => s.id === id)?.name ?? null;
  const all: Deadline[] = assignments
    .filter((a) => a.status !== "done")
    .map((a): Deadline => ({
      key: `assignment:${a.id}`,
      title: a.title,
      subject: nameOf(a.subject_id),
      day: day(a.due_date),
      days: daysBetween(today, day(a.due_date)),
      type: "assignment",
      assignment: a,
      subjectId: a.subject_id,
    }));
  const tests = assessments.map((a): Deadline => ({
    key: `assessment:${a.id}`,
    title: a.title,
    subject: nameOf(a.subject_id),
    day: day(a.date),
    days: daysBetween(today, day(a.date)),
    type: "test",
    assessment: a,
    subjectId: a.subject_id,
  }));
  const exams = subjects
    // The same exam is often entered as a test too.
    .filter((s) => s.exam_date && !tests.some((t) => t.subjectId === s.id && t.day === day(s.exam_date!)))
    .map((s): Deadline => ({
      key: `exam:${s.id}`,
      title: `${s.name} exam`,
      subject: null,
      day: day(s.exam_date!),
      days: daysBetween(today, day(s.exam_date!)),
      type: "exam",
      subjectId: s.id,
    }));
  return all
    .concat(tests.concat(exams).filter((d) => d.days >= 0))
    .sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
}

/** "Today", "Tomorrow", "In 9 days", "2 days late". */
export function daysText(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `In ${days} days`;
  return days === -1 ? "1 day late" : `${-days} days late`;
}

/** The next exam of any subject, or null. */
export function nextExam(subjects: Subject[], today: string): { name: string; days: number } | null {
  const coming = subjects
    .filter((s) => s.exam_date)
    .map((s) => ({ name: s.name, days: daysBetween(today, day(s.exam_date!)) }))
    .filter((exam) => exam.days >= 0)
    .sort((a, b) => a.days - b.days);
  return coming[0] ?? null;
}

/** Minutes studied in the last seven days, today included. */
export function weekMinutes(sessions: StudySession[], today: string): number {
  return sessions
    .filter((s) => {
      const ago = daysBetween(day(s.date), today);
      return ago >= 0 && ago < 7;
    })
    .reduce((sum, s) => sum + s.duration_minutes, 0);
}

/** How long ago a topic was studied, for the middle of a sentence, or null if it never was. */
export function studiedText(at: string | null, now: Date): string | null {
  return at ? dayInText(dayKey(new Date(at)), now) : null;
}

/** "Wed 30 Dec". */
export const dateText = (value: string, now: Date) => dayName(day(value), now);

/** The marks as a percentage, or null while they aren't complete. */
export function scoreOf(a: Pick<Assessment, "obtained_marks" | "max_marks">): number | null {
  if (a.obtained_marks === null || !a.max_marks) return null;
  return Math.round((a.obtained_marks / a.max_marks) * 100);
}

/** The average score of the tests that have marks, or null. */
export function averageScore(assessments: Assessment[]): number | null {
  const exact = assessments
    .filter((a) => scoreOf(a) !== null)
    .map((a) => (a.obtained_marks! / a.max_marks!) * 100);
  return exact.length ? Math.round(exact.reduce((sum, score) => sum + score, 0) / exact.length) : null;
}

export interface TopicLine {
  topic: Topic;
  depth: number;
  /** How many topics are directly under it. */
  children: number;
}

/** The topics of one subject as the lines to draw, oldest first. What is under a closed topic is left out. */
export function topicLines(topics: Topic[], isOpen: (id: string) => boolean): TopicLine[] {
  const known = topics.map((t) => t.id);
  const under = (parent: string | null) =>
    topics
      // A topic whose parent didn't come along would otherwise be nowhere.
      .filter((t) => (t.parent_id && known.indexOf(t.parent_id) >= 0 ? t.parent_id : null) === parent)
      .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.name.localeCompare(b.name));
  const lines = (parent: string | null, depth: number): TopicLine[] =>
    under(parent).reduce<TopicLine[]>((out, topic) => {
      const line = { topic, depth, children: under(topic.id).length };
      return out.concat(line, line.children && isOpen(topic.id) ? lines(topic.id, depth + 1) : []);
    }, []);
  return lines(null, 0);
}

/** A topic's id and those of everything below it. Deleting it deletes them all. */
export function withSubtopics(topics: Topic[], id: string): string[] {
  return topics
    .filter((t) => t.parent_id === id)
    .reduce<string[]>((ids, child) => ids.concat(withSubtopics(topics, child.id)), [id]);
}

/** True for a whole "YYYY-MM-DD". A date box is empty, or in the year 0002, while someone types in it. */
export const isWholeDay = (value: string) => /^[12]\d{3}-\d\d-\d\d$/.test(value) && !isNaN(parseLocalDate(value).getTime());
