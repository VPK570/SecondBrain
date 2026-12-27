"use client";

import { useState, type FormEvent } from "react";
import { Button, Field, Segmented, Sheet } from "@/components/retro";
import { Group } from "@/components/tasks/Group";
import { createHabit, deleteHabit, updateHabit } from "@/lib/habitActions";
import type { Habit } from "@/lib/habitQueries";
import { toast } from "@/lib/toast";

export interface HabitSheetProps {
  userId: string;
  /** The habit to edit, "new" for an empty form, or null while it is closed. */
  habit: Habit | "new" | null;
  onClose: () => void;
}

/** Add or edit a habit, put it away, or delete it. */
export function HabitSheet({ userId, habit, onClose }: HabitSheetProps) {
  return (
    <Sheet open={habit !== null} onClose={onClose} title={habit === "new" ? "New habit" : "Edit habit"}>
      {habit && (
        <HabitForm key={habit === "new" ? "new" : habit.id} userId={userId} habit={habit === "new" ? null : habit} onClose={onClose} />
      )}
    </Sheet>
  );
}

const PERIOD = { daily: "a day", weekly: "a week", monthly: "a month" };
const MOST = 99;

function HabitForm({ userId, habit, onClose }: { userId: string; habit: Habit | null; onClose: () => void }) {
  const [name, setName] = useState(habit?.name ?? "");
  const [frequency, setFrequency] = useState<Habit["frequency"]>(habit?.frequency ?? "daily");
  const [times, setTimes] = useState(String(habit?.target_count ?? 1));
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const target = Number(times);
  const timesOk = /^\d+$/.test(times) && target >= 1 && target <= MOST;
  const away = Boolean(habit?.archived_at);
  // The column is missing until its migration has been run.
  const canPutAway = habit?.archived_at !== undefined;

  /** Closes the sheet when it worked. Otherwise everything typed is still there. */
  async function run(work: () => Promise<boolean>) {
    if (busy) return false;
    setBusy(true);
    const ok = await work();
    setBusy(false);
    if (ok) onClose();
    return ok;
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !timesOk) return;
    const fields = { name: name.trim(), frequency, target_count: target };
    void run(() => (habit ? updateHabit(userId, habit, fields) : createHabit(userId, fields)));
  }

  async function putAway() {
    if (!habit) return;
    const before = habit.archived_at ?? null;
    const ok = await run(() => updateHabit(userId, habit, { archived_at: away ? null : new Date().toISOString() }));
    if (ok) {
      toast.undo(away ? `${habit.name} is back` : `${habit.name} is put away`, () => void updateHabit(userId, habit, { archived_at: before }), "habit");
    }
  }

  return (
    <form onSubmit={save}>
      <Field label="Name" autoFocus={!habit} value={name} placeholder="Read 20 pages" onChange={(event) => setName(event.target.value)} />
      <Group label="How often" className="[&>div]:p-0">
        <Segmented<Habit["frequency"]>
          label="How often"
          value={frequency}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
            { value: "monthly", label: "Monthly" },
          ]}
          onChange={setFrequency}
        />
      </Group>
      <Field
        label={`Times ${PERIOD[frequency]}`}
        type="number"
        inputMode="numeric"
        min={1}
        max={MOST}
        className="mt-4"
        value={times}
        error={timesOk ? null : `Pick a number from 1 to ${MOST}.`}
        hint={frequency === "daily" ? "Use 8 for eight glasses of water, for example." : "Each day you tick counts once."}
        onChange={(event) => setTimes(event.target.value)}
      />
      <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
        <Button type="submit" variant="main" className="flex-1" disabled={!name.trim() || !timesOk} busy={busy}>
          {habit ? "Save" : "Add habit"}
        </Button>
        {habit && (
          <>
            <Button icon={away ? "up" : "inbox"} disabled={!canPutAway} busy={busy} onClick={() => void putAway()}>
              {away ? "Bring back" : "Put away"}
            </Button>
            <Button variant="danger" icon="trash" busy={busy} onClick={() => setSure(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
      {habit && (
        <p className="mt-3 text-body-md text-dim">
          {canPutAway
            ? "Put away hides a habit and keeps its history. You can bring it back any time."
            : "To put habits away, run docs/migrations/020_habit_archive.sql in the Supabase SQL Editor first."}
        </p>
      )}

      <Sheet open={sure} onClose={() => setSure(false)} title="Delete this habit?">
        <p className="break-words text-[19px]">{habit?.name}</p>
        <p className="mt-2 text-body-md text-dim">
          Its whole history goes too, for good.{canPutAway && !away && " Put it away instead to keep it."}
        </p>
        <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
          <Button variant="main" className="flex-1" onClick={() => setSure(false)}>
            Keep it
          </Button>
          <Button variant="danger" busy={busy} onClick={() => habit && void run(() => deleteHabit(userId, habit))}>
            Delete
          </Button>
        </div>
      </Sheet>
    </form>
  );
}
