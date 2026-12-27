"use client";

import { useMemo, useState } from "react";
import { Empty, LoadState, Page, PageTop, pottoFor, Section, Segmented } from "@/components/retro";
import { Crew } from "@/components/done/Crew";
import { DoneDays } from "@/components/done/DoneDays";
import { DoneSummary } from "@/components/done/DoneSummary";
import { TimeSpent } from "@/components/done/TimeSpent";
import { reopenTask } from "@/lib/dayActions";
import { crewTotals, doneEntries, projectTime, rangeDays, type Range } from "@/lib/done";
import { useFocusSessions, useStopForgotten } from "@/lib/focus";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import { useNotes } from "@/lib/notes";
import { useProjects, useStudySessions, useSubjects, useTasks } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { habitStreak } from "@/lib/timeline";
import { useNow } from "@/lib/useNow";

const ranges: { value: Range; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

const nothing: Record<Range, string> = {
  today: "Nothing finished yet today.",
  week: "Nothing finished yet this week.",
  month: "Nothing finished yet this month.",
};
const timeTitle: Record<Range, string> = {
  today: "Where today went",
  week: "Where this week went",
  month: "Where this month went",
};

export function DoneClient() {
  const { id: userId } = useUser();
  const now = useNow();
  const [range, setRange] = useState<Range>("today");

  const tasks = useTasks(userId);
  const habits = useHabits(userId);
  const logs = useHabitLogs(userId);
  const focus = useFocusSessions(userId);
  const study = useStudySessions(userId);
  const subjects = useSubjects(userId);
  const projects = useProjects(userId);
  const notes = useNotes(userId);
  useStopForgotten(userId, focus.sessions, now);

  const { days, entries, byProject, totals, best } = useMemo(() => {
    const input = {
      now,
      tasks: tasks.rows,
      habits: habits.rows,
      logs: logs.rows,
      focus: focus.rows,
      study: study.rows,
      subjects: subjects.rows,
    };
    const inRange = rangeDays(range, now);
    const streaks = habits.rows
      .filter((habit) => habit.frequency === "daily")
      .map((habit) => ({ name: habit.name, days: habitStreak(habit, logs.rows, now) }))
      .sort((a, b) => b.days - a.days);
    return {
      days: inRange,
      entries: doneEntries(input, inRange),
      byProject: projectTime(focus.rows, tasks.rows, projects.rows, inRange, now),
      totals: crewTotals(input),
      best: streaks[0]?.days ? streaks[0] : null,
    };
  }, [now, range, tasks.rows, habits.rows, logs.rows, focus.rows, study.rows, subjects.rows, projects.rows]);

  const timeReady = focus.status === "ready" && study.status === "ready";
  return (
    <Page wide>
      <PageTop title="Done" back="/more" />
      <div className="px-[17px] pt-1 lg:max-w-[460px]">
        <Segmented label="Show" value={range} options={ranges} onChange={setRange} />
      </div>
      <LoadState of={[tasks, habits, logs]}>
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
          <div>
            <DoneSummary
              range={range}
              days={days}
              entries={entries}
              streak={best && `Longest streak right now: ${best.name}, ${best.days} ${best.days === 1 ? "day" : "days"}`}
            />
            <LoadState of={[focus, study, subjects, projects]} rows={2}>
              <Section title={timeTitle[range]}>
                <TimeSpent range={range} from={days[0]} entries={entries} projects={byProject} />
              </Section>
            </LoadState>
          </div>
          <div>
            {entries.length ? (
              <DoneDays key={range} entries={entries} onReopen={(task) => void reopenTask(userId, task)} />
            ) : (
              <Section>
                <Empty>{nothing[range]}</Empty>
              </Section>
            )}
          </div>
        </div>
        <Crew
          potto={pottoFor(best?.days ?? 0)}
          totals={{
            task: totals.tasks,
            habit: totals.habits,
            event: timeReady ? totals.hours : null,
            note: notes.status === "ready" ? notes.notes.length : null,
          }}
        />
      </LoadState>
    </Page>
  );
}
