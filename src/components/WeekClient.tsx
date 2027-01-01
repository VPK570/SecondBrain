"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink, Empty, LoadState, Page, PageTop, Row, Section, Segmented } from "@/components/retro";
import { DoneSummary } from "@/components/done/DoneSummary";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { Slipped } from "@/components/week/Slipped";
import { useCalendarEvents } from "@/lib/calendarClient";
import { dayKey } from "@/lib/dates";
import { moveTasks } from "@/lib/dayActions";
import { changesFor, dropPatch, moveToDay } from "@/lib/dayPlan";
import { doneEntries, minutesOf } from "@/lib/done";
import { useFocusSessions } from "@/lib/focus";
import { GLANCE_DAYS } from "@/lib/glance";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import { useAssessments, useAssignments, useStudySessions, useSubjects, useTasks } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { finishTask } from "@/lib/taskActions";
import { dayName } from "@/lib/taskWhen";
import { durationText, type TaskItem } from "@/lib/timeline";
import { useNow } from "@/lib/useNow";
import { firstWeek, habitWeek, laterDays, movedMessage, nextDays, slipped, weekDays, type Which } from "@/lib/week";

const weeks: { value: Which; label: string }[] = [
  { value: "this", label: "This week" },
  { value: "last", label: "Last week" },
];

/** The weekly review: what got done, what slipped and what is next. */
export function WeekClient() {
  const { id: userId } = useUser();
  const router = useRouter();
  const now = useNow();
  const [which, setWhich] = useState<Which>(() => firstWeek(now));
  const [openId, setOpenId] = useState<string | null>(null);

  const tasks = useTasks(userId);
  const habits = useHabits(userId);
  const logs = useHabitLogs(userId);
  const focus = useFocusSessions(userId);
  const study = useStudySessions(userId);
  const subjects = useSubjects(userId);
  const assignments = useAssignments(userId);
  const assessments = useAssessments(userId);
  const calendar = useCalendarEvents(dayKey(now), GLANCE_DAYS);

  const week = useMemo(() => {
    const days = weekDays(which, now);
    const entries = doneEntries(
      { now, tasks: tasks.rows, habits: habits.rows, logs: logs.rows, focus: focus.rows, study: study.rows, subjects: subjects.rows },
      days
    );
    return { days, entries, habits: habitWeek(habits.rows, logs.rows, days, now) };
  }, [which, now, tasks.rows, habits.rows, logs.rows, focus.rows, study.rows, subjects.rows]);
  const late = useMemo(() => slipped(tasks.rows, now), [tasks.rows, now]);
  const ahead = useMemo(
    () =>
      nextDays({
        now,
        tasks: tasks.rows,
        events: calendar.events,
        assignments: assignments.rows,
        assessments: assessments.rows,
        subjects: subjects.rows,
      }),
    [now, tasks.rows, calendar.events, assignments.rows, assessments.rows, subjects.rows]
  );

  const minutes = minutesOf(week.entries, "focus") + minutesOf(week.entries, "study");
  const move = (items: TaskItem[], day: string) => {
    const changes = changesFor(items.map((item) => item.task), (task) => moveToDay(task, day, now));
    void moveTasks(userId, changes, movedMessage(items.length, day, now));
  };
  const drop = (item: TaskItem) =>
    void moveTasks(userId, changesFor([item.task], (task) => dropPatch(task, now)), `${item.title} has no day now`);

  return (
    <Page wide>
      <PageTop title="Your week" back="/more" />
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
        <div>
          <div className="px-[17px] pt-1 lg:max-w-[460px]">
            <Segmented label="Show" value={which} options={weeks} onChange={setWhich} />
          </div>
          <LoadState of={[tasks, habits, logs]}>
            <DoneSummary range="week" when={which === "last" ? "last week" : undefined} days={week.days} entries={week.entries} streak={null} />
            {minutes >= 1 && <p className="px-5 pt-2 text-sub text-dim">{durationText(minutes)} of focus and study</p>}
            {week.habits.length > 0 && (
              <Section title="Habits">
                {week.habits.map(({ habit, count, of }) => (
                  <Row key={habit.id} kind="habit" title={habit.name} at={`${count} of ${of}${habit.frequency === "daily" ? " days" : ""}`} />
                ))}
              </Section>
            )}
            <Section>
              <ButtonLink href="/done" className="ml-[3px]">
                Everything you finished
              </ButtonLink>
            </Section>
          </LoadState>
        </div>
        <div>
          <LoadState of={[tasks]}>
            <Slipped
              items={late}
              days={laterDays(now)}
              now={now}
              onFinish={(item) => void finishTask(userId, item.task)}
              onOpen={(item) => setOpenId(item.task.id)}
              onMove={move}
              onDrop={drop}
            />
          </LoadState>
          <LoadState of={[tasks, subjects, assignments, assessments]} rows={3}>
            <Section title="Next 7 days">
              {calendar.status === "error" && <p className="text-body-md text-dim">Your calendar couldn&apos;t be loaded, so events are missing here.</p>}
              {ahead.length === 0 && <Empty mon="tock">Nothing planned yet.</Empty>}
              {ahead.map(({ day, items }) => (
                <div key={day} className="pt-2">
                  <h3 className="font-pixel text-pixel text-dim">{dayName(day, now)}</h3>
                  {items.map(({ key, title, kind, task, page }) => (
                    <Row key={key} kind={kind} title={title} onOpen={() => (task ? setOpenId(task.id) : router.push(`/${page}`))} />
                  ))}
                </div>
              ))}
            </Section>
          </LoadState>
        </div>
      </div>
      <TaskDetailSheet task={tasks.tasks.find((task) => task.id === openId) ?? null} onClose={() => setOpenId(null)} />
    </Page>
  );
}
