"use client";

import { useMemo, useState } from "react";
import { Button, Chip, Empty, IconButton, LoadState, Mon, Page, PageTop, pottoFor, Section } from "@/components/retro";
import { HabitRow } from "@/components/habits/HabitRow";
import { HabitSheet } from "@/components/habits/HabitSheet";
import { HistorySheet } from "@/components/habits/HistorySheet";
import { MonthCard } from "@/components/habits/MonthCard";
import { daysText, Plant } from "@/components/habits/Plant";
import { dayKey } from "@/lib/dates";
import { setHabitCount, updateHabit } from "@/lib/habitActions";
import { habitState, indexLogs, type HabitState } from "@/lib/habitGrowth";
import { useHabitLogs, useHabits, type Habit } from "@/lib/habitQueries";
import { useUser } from "@/lib/session";
import { toast } from "@/lib/toast";

/** Something nice when a tick makes a Potto grow. */
function doneMessage({ habit, days, log }: HabitState): string {
  const after = days + (log ? 0 : 1);
  if (pottoFor(after) === pottoFor(days)) return `${habit.name} done`;
  return after >= 21 ? `${habit.name} is in full flower!` : `${habit.name} has sprouted!`;
}

/** The habit garden. */
export function HabitsClient() {
  const { id: userId } = useUser();
  const habitList = useHabits(userId);
  const logList = useHabitLogs(userId);
  const { habits, archived } = habitList;
  const [editing, setEditing] = useState<string | null>(null);
  const [historyOf, setHistoryOf] = useState<string | null>(null);

  const index = useMemo(() => indexLogs(logList.logs), [logList.logs]);
  // Oldest first, so a new Potto is planted at the end.
  const states = useMemo(() => habits.map((habit) => habitState(habit, index)).reverse(), [habits, index]);
  const all = habits.concat(archived);
  const left = states.filter((state) => !state.done).length;

  const setDay = (habit: Habit, day: string, count: number) =>
    setHabitCount(userId, habit, day, count, index[habit.id]?.[day]);

  async function countToday(state: HabitState, count: number) {
    const day = dayKey(new Date());
    const before = state.log?.count ?? 0;
    const saved = await setDay(state.habit, day, count);
    if (!saved || count <= before || state.count - before + count < state.target) return;
    // Its row is on the server by now, so Undo doesn't need the one from before.
    const log = { id: "", user_id: userId, notes: null, habit_id: state.habit.id, logged_date: day, count };
    toast.undo(doneMessage(state), () => void setHabitCount(userId, state.habit, day, before, log), "habit");
  }

  return (
    <Page wide>
      <PageTop title="Habit garden" back="/more">
        <IconButton icon="plus" label="New habit" onClick={() => setEditing("new")} />
      </PageTop>
      <p className="max-w-[640px] px-5 text-body-md text-dim">
        Each habit is its own Potto. It sprouts at 4 days and flowers at 21. If you miss a day it waits for you, and never
        wilts.
      </p>

      <LoadState of={[habitList, logList]}>
        {habits.length === 0 ? (
          <Section>
            <Empty
              mon="potto0"
              action={
                <Button kind="habit" icon="plus" onClick={() => setEditing("new")}>
                  Plant a habit
                </Button>
              }
            >
              {archived.length ? "Every habit is put away." : "Nothing planted yet. Start with one small thing."}
            </Empty>
          </Section>
        ) : (
          <div className="md:grid md:grid-cols-2 md:gap-x-4">
            <Section className="!pt-2">
              <ul>
                {states.map((state) => (
                  <Plant key={state.habit.id} state={state} onHistory={setHistoryOf} onEdit={setEditing} />
                ))}
              </ul>
            </Section>
            <div>
              <Section
                title="Today"
                action={<span className="font-pixel text-pixel text-dim">{left ? `${left} left` : "All done"}</span>}
              >
                {states.map((state) => (
                  <HabitRow key={state.habit.id} state={state} onCount={countToday} onOpen={setHistoryOf} />
                ))}
              </Section>
              <MonthCard habits={habits} index={index} />
            </div>
          </div>
        )}

        {archived.length > 0 && (
          <Section title="Put away">
            <ul>
              {archived.map((habit) => {
                const { days } = habitState(habit, index);
                return (
                  <li key={habit.id} className="flex items-center gap-3 border-b-3 border-line py-2.5">
                    <Mon name={pottoFor(days)} size={42} />
                    <button type="button" className="min-h-[44px] min-w-0 flex-1 text-left" onClick={() => setHistoryOf(habit.id)}>
                      <span className="block break-words text-row">{habit.name}</span>
                      <span className="block text-sub text-dim">{daysText(days)}</span>
                    </button>
                    <Chip icon="up" className="mr-[3px]" onClick={() => void updateHabit(userId, habit, { archived_at: null })}>
                      Bring back
                    </Chip>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
      </LoadState>

      <HistorySheet
        state={withId(all, historyOf, (habit) => habitState(habit, index))}
        logs={(historyOf && index[historyOf]) || {}}
        onSet={setDay}
        onEdit={(id) => {
          setHistoryOf(null);
          setEditing(id);
        }}
        onClose={() => setHistoryOf(null)}
      />
      <HabitSheet
        userId={userId}
        habit={editing === "new" ? "new" : withId(all, editing, (habit) => habit)}
        onClose={() => setEditing(null)}
      />
    </Page>
  );
}

function withId<T>(habits: Habit[], id: string | null, make: (habit: Habit) => T): T | null {
  const habit = habits.find((row) => row.id === id);
  return habit ? make(habit) : null;
}
