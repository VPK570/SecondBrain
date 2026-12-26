"use client";

import { useState, useMemo, useCallback } from "react";
import { Plus, X, Repeat, ChevronLeft, ChevronRight, Trash2, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { setHabitCount, toggleHabitForDay } from "@/lib/habitActions";
import { LoadState } from "@/components/retro";
import { useHabits, useHabitLogs, type Habit, type HabitLog } from "@/lib/habitQueries";
import { useUser } from "@/lib/session";

const EMOJI_OPTIONS = ["✓", "💪", "📚", "🧘", "💧", "🏃", "✍️", "🎯", "😴", "🥗", "🧹", "💰"];

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getCompletionRatio(date: string, logs: HabitLog[], habits: Habit[]): number {
  if (habits.length === 0) return 0;
  const completed = habits.filter((h) => {
    const log = logs.find((l) => l.habit_id === h.id && l.logged_date === date);
    return log && log.count >= h.target_count;
  }).length;
  return completed / habits.length;
}

function getCurrentStreak(logs: HabitLog[], habits: Habit[]): number {
  if (habits.length === 0) return 0;
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (getCompletionRatio(dateStr, logs, habits) === 1) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function getBestStreak(logs: HabitLog[], habits: Habit[]): number {
  if (habits.length === 0 || logs.length === 0) return 0;
  const dates = Array.from(new Set(logs.map((l) => l.logged_date))).sort();
  let best = 0;
  let current = 0;
  let prev: string | null = null;
  for (const date of dates) {
    if (getCompletionRatio(date, logs, habits) === 1) {
      if (prev) {
        const prevDate = new Date(prev);
        const currDate = new Date(date);
        const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / 86400000);
        if (diffDays === 1) {
          current++;
        } else {
          current = 1;
        }
      } else {
        current = 1;
      }
      best = Math.max(best, current);
      prev = date;
    }
  }
  return best;
}

function getCompletionRate(logs: HabitLog[], habits: Habit[]): number {
  if (habits.length === 0) return 0;
  const now = new Date();
  const dayOfMonth = now.getDate();
  let completedDays = 0;
  for (let i = 1; i <= dayOfMonth; i++) {
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
    if (getCompletionRatio(dateStr, logs, habits) > 0) {
      completedDays++;
    }
  }
  return Math.round((completedDays / dayOfMonth) * 100);
}

function HeatmapGrid({ month, logs, habits }: { month: Date; logs: HabitLog[]; habits: Habit[] }) {
  const year = month.getFullYear();
  const m = month.getMonth();
  const firstDay = new Date(year, m, 1);
  const lastDay = new Date(year, m + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: { date: string; ratio: number; day: number; isCurrentMonth: boolean }[] = [];

  for (let i = 0; i < startOffset; i++) {
    const d = new Date(year, m, -startOffset + i + 1);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    cells.push({ date: dateStr, ratio: getCompletionRatio(dateStr, logs, habits), day: d.getDate(), isCurrentMonth: false });
  }
  for (let i = 1; i <= daysInMonth; i++) {
    const dateStr = `${year}-${String(m + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
    cells.push({ date: dateStr, ratio: getCompletionRatio(dateStr, logs, habits), day: i, isCurrentMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const d = new Date(year, m + 1, cells.length - startOffset - daysInMonth + 1);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    cells.push({ date: dateStr, ratio: getCompletionRatio(dateStr, logs, habits), day: d.getDate(), isCurrentMonth: false });
  }

  const getColor = (ratio: number, isCurrentMonth: boolean) => {
    if (!isCurrentMonth) return "bg-transparent";
    if (ratio === 0) return "bg-surface-container-high";
    if (ratio <= 0.25) return "bg-primary-container/20";
    if (ratio <= 0.5) return "bg-primary-container/40";
    if (ratio <= 0.75) return "bg-primary-container/60";
    return "bg-primary-container/80";
  };

  const dayLabels = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

  return (
    <div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {dayLabels.map((label, i) => (
          <div key={i} className="text-center font-label-md text-label-md text-muted-foreground text-[10px] h-4">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, i) => (
          <div
            key={i}
            title={`${cell.date}: ${Math.round(cell.ratio * 100)}%`}
            className={`aspect-square rounded-sm ${getColor(cell.ratio, cell.isCurrentMonth)} ${
              cell.isCurrentMonth ? "cursor-default" : "opacity-30"
            } transition-colors`}
          />
        ))}
      </div>
      <div className="flex items-center gap-xs mt-sm justify-end">
        <span className="font-label-md text-label-md text-muted-foreground text-[10px]">Less</span>
        {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
          <div key={i} className={`w-3 h-3 rounded-sm ${getColor(r, true)}`} />
        ))}
        <span className="font-label-md text-label-md text-muted-foreground text-[10px]">More</span>
      </div>
    </div>
  );
}

function HabitDialog({
  open,
  onClose,
  onSave,
  title,
  saving,
  name,
  setName,
  icon,
  setIcon,
  frequency,
  setFrequency,
  targetCount,
  setTargetCount,
}: {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  title: string;
  saving: boolean;
  name: string;
  setName: (v: string) => void;
  icon: string;
  setIcon: (v: string) => void;
  frequency: "daily" | "weekly" | "monthly";
  setFrequency: (v: "daily" | "weekly" | "monthly") => void;
  targetCount: number;
  setTargetCount: (v: number) => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
        <div className="flex items-center justify-between mb-md">
          <h3 className="font-headline-md text-headline-md text-foreground">{title}</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-md">
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Name</label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") onSave(); }}
              placeholder="e.g. Meditate, Read, Exercise"
              className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
            />
          </div>
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Icon</label>
            <div className="flex flex-wrap gap-xs">
              {EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => setIcon(emoji)}
                  className={`w-9 h-9 rounded flex items-center justify-center text-lg transition-all ${
                    icon === emoji
                      ? "bg-primary-container text-on-primary-container ring-2 ring-primary"
                      : "bg-surface hover:bg-surface-container-high"
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-sm">
            <div>
              <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as "daily" | "weekly" | "monthly")}
                className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Target Count</label>
              <input
                type="number"
                min={1}
                max={30}
                value={targetCount}
                onChange={(e) => setTargetCount(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
              />
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-sm mt-lg">
          <button
            onClick={onClose}
            className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onSave}
            disabled={!name.trim() || saving}
            className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function HabitsClient() {
  const { id: userId } = useUser();
  const habitList = useHabits(userId);
  const logList = useHabitLogs(userId);
  const { habits } = habitList;
  const { logs } = logList;
  const supabase = createClient();

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addIcon, setAddIcon] = useState("✓");
  const [addFrequency, setAddFrequency] = useState<"daily" | "weekly" | "monthly">("daily");
  const [addTargetCount, setAddTargetCount] = useState(1);
  const [adding, setAdding] = useState(false);

  const [editHabit, setEditHabit] = useState<Habit | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("✓");
  const [editFrequency, setEditFrequency] = useState<"daily" | "weekly" | "monthly">("daily");
  const [editTargetCount, setEditTargetCount] = useState(1);
  const [editing, setEditing] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<Habit | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState(new Date());

  const todayStr = useMemo(() => getTodayStr(), []);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.logged_date === todayStr),
    [logs, todayStr]
  );

  const completedToday = useMemo(
    () => habits.filter((h) => {
      const log = todayLogs.find((l) => l.habit_id === h.id);
      return log && log.count >= h.target_count;
    }).length,
    [habits, todayLogs]
  );

  const currentStreak = useMemo(() => getCurrentStreak(logs, habits), [logs, habits]);
  const bestStreak = useMemo(() => getBestStreak(logs, habits), [logs, habits]);
  const completionRate = useMemo(() => getCompletionRate(logs, habits), [logs, habits]);

  const toggleHabit = useCallback(async (habit: Habit) => {
    const existingLog = todayLogs.find((l) => l.habit_id === habit.id);
    await toggleHabitForDay(userId, habit, todayStr, existingLog);
  }, [todayLogs, userId, todayStr]);

  const adjustCount = useCallback(async (habitId: string, delta: number) => {
    const existingLog = todayLogs.find((l) => l.habit_id === habitId);
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;

    const newCount = Math.max(0, Math.min(habit.target_count, (existingLog?.count ?? 0) + delta));
    await setHabitCount(userId, habit, todayStr, newCount, existingLog);
  }, [todayLogs, habits, userId, todayStr]);

  async function createHabit() {
    if (!addName.trim()) return;
    setAdding(true);
    const res = await runMutation({
      request: () =>
        supabase
          .from("habits")
          .insert({
            name: addName.trim(),
            icon: addIcon,
            frequency: addFrequency,
            target_count: addTargetCount,
            user_id: userId,
          })
          .select("id"),
      revalidateKeys: [`habits:${userId}`],
      errorMsg: "Couldn't create habit",
    });
    setAdding(false);
    if (!res.ok) return;
    setAddName("");
    setAddIcon("✓");
    setAddFrequency("daily");
    setAddTargetCount(1);
    setAddOpen(false);
  }

  function openEdit(habit: Habit) {
    setEditHabit(habit);
    setEditName(habit.name);
    setEditIcon(habit.icon);
    setEditFrequency(habit.frequency);
    setEditTargetCount(habit.target_count);
  }

  async function saveEdit() {
    if (!editHabit || !editName.trim()) return;
    setEditing(true);
    const target = editHabit;
    const patch = { name: editName.trim(), icon: editIcon, frequency: editFrequency, target_count: editTargetCount };
    const res = await runMutation<Habit[]>({
      key: `habits:${userId}`,
      optimistic: (list) => (list ?? []).map((h) => (h.id === target.id ? { ...h, ...patch } : h)),
      request: () => supabase.from("habits").update(patch).eq("id", target.id).select("id"),
      errorMsg: "Couldn't save habit",
    });
    setEditing(false);
    if (res.ok) setEditHabit(null);
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    const target = deleteConfirm;
    const res = await runMutation<Habit[]>({
      key: `habits:${userId}`,
      optimistic: (list) => (list ?? []).filter((h) => h.id !== target.id),
      request: () => supabase.from("habits").delete().eq("id", target.id).select("id"),
      revalidateKeys: [`habitLogs:${userId}`],
      errorMsg: "Couldn't delete habit",
    });
    setDeleting(false);
    if (res.ok) setDeleteConfirm(null);
  }

  const monthLabel = selectedMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const prevMonth = () => {
    const d = new Date(selectedMonth);
    d.setMonth(d.getMonth() - 1);
    setSelectedMonth(d);
  };

  const nextMonth = () => {
    const d = new Date(selectedMonth);
    d.setMonth(d.getMonth() + 1);
    setSelectedMonth(d);
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            Habits
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground flex items-center gap-sm">
            <Repeat className="w-4 h-4" />
            {habitList.status === "ready" && logList.status === "ready"
              ? `${completedToday}/${habits.length} completed today`
              : "Watch each habit grow"}
          </p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="flex items-center gap-xs px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          Add Habit
        </button>
      </div>

      <LoadState of={[habitList, logList]}>
      {/* Today's Checklist */}
      <div className="surface-1 rounded-lg overflow-hidden mb-lg">
        <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
          <h3 className="font-headline-md text-headline-md text-foreground font-medium">
            Today
          </h3>
          <span className="font-mono text-mono text-[11px] text-muted-foreground">
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
          </span>
        </div>
        <div className="p-sm flex flex-col gap-xs">
          {habits.length === 0 ? (
            <p className="text-muted-foreground font-body-md text-body-md text-center py-lg">
              No habits yet. Create one to get started.
            </p>
          ) : (
            habits.map((habit) => {
              const log = todayLogs.find((l) => l.habit_id === habit.id);
              const isComplete = log ? log.count >= habit.target_count : false;
              const isCountBased = habit.target_count > 1;
              const currentCount = log?.count ?? 0;

              return (
                <div
                  key={habit.id}
                  className="flex items-center gap-sm p-sm rounded hover:bg-surface-container-high transition-colors group"
                >
                  <button
                    onClick={() => toggleHabit(habit)}
                    className={`w-6 h-6 rounded border-2 flex items-center justify-center shrink-0 transition-all ${
                      isComplete
                        ? "bg-primary border-primary text-on-primary"
                        : "border-outline-variant hover:border-primary"
                    }`}
                  >
                    {isComplete && (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>

                  <span className="text-lg">{habit.icon}</span>

                  <div className="flex-1 min-w-0">
                    <p className={`font-body-md text-body-md ${isComplete ? "text-muted-foreground line-through" : "text-foreground"}`}>
                      {habit.name}
                    </p>
                    <p className="font-label-md text-label-md text-muted-foreground">
                      {habit.frequency}{isCountBased ? ` · ${habit.target_count}x` : ""}
                    </p>
                  </div>

                  {isCountBased && (
                    <div className="flex items-center gap-xs">
                      <button
                        onClick={() => adjustCount(habit.id, -1)}
                        disabled={currentCount === 0}
                        className="w-6 h-6 rounded border border-outline-variant flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-surface-container-high disabled:opacity-30 transition-all"
                      >
                        -
                      </button>
                      <span className="font-mono text-mono text-sm text-foreground w-6 text-center">
                        {currentCount}
                      </span>
                      <button
                        onClick={() => adjustCount(habit.id, 1)}
                        disabled={currentCount >= habit.target_count}
                        className="w-6 h-6 rounded border border-outline-variant flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-surface-container-high disabled:opacity-30 transition-all"
                      >
                        +
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => openEdit(habit)}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-all"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(habit)}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Calendar Heatmap */}
      <div className="surface-1 rounded-lg overflow-hidden mb-lg">
        <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
          <button onClick={prevMonth} className="text-muted-foreground hover:text-foreground p-1">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h3 className="font-headline-md text-headline-md text-foreground font-medium">
            {monthLabel}
          </h3>
          <button onClick={nextMonth} className="text-muted-foreground hover:text-foreground p-1">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="p-md">
          <HeatmapGrid month={selectedMonth} logs={logs} habits={habits} />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-gutter">
        <div className="surface-1 rounded-lg p-md text-center">
          <p className="font-label-md text-label-md text-muted-foreground mb-xs">Current Streak</p>
          <p className="font-headline-lg text-headline-lg text-foreground font-semibold">{currentStreak}</p>
          <p className="font-mono text-mono text-[10px] text-muted-foreground">days</p>
        </div>
        <div className="surface-1 rounded-lg p-md text-center">
          <p className="font-label-md text-label-md text-muted-foreground mb-xs">Best Streak</p>
          <p className="font-headline-lg text-headline-lg text-foreground font-semibold">{bestStreak}</p>
          <p className="font-mono text-mono text-[10px] text-muted-foreground">days</p>
        </div>
        <div className="surface-1 rounded-lg p-md text-center">
          <p className="font-label-md text-label-md text-muted-foreground mb-xs">This Month</p>
          <p className="font-headline-lg text-headline-lg text-foreground font-semibold">{completionRate}%</p>
          <p className="font-mono text-mono text-[10px] text-muted-foreground">completion</p>
        </div>
      </div>

      </LoadState>

      {/* Add Habit Dialog */}
      <HabitDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSave={createHabit}
        title="New Habit"
        saving={adding}
        name={addName}
        setName={setAddName}
        icon={addIcon}
        setIcon={setAddIcon}
        frequency={addFrequency}
        setFrequency={setAddFrequency}
        targetCount={addTargetCount}
        setTargetCount={setAddTargetCount}
      />

      {/* Edit Habit Dialog */}
      <HabitDialog
        open={!!editHabit}
        onClose={() => setEditHabit(null)}
        onSave={saveEdit}
        title="Edit Habit"
        saving={editing}
        name={editName}
        setName={setEditName}
        icon={editIcon}
        setIcon={setEditIcon}
        frequency={editFrequency}
        setFrequency={setEditFrequency}
        targetCount={editTargetCount}
        setTargetCount={setEditTargetCount}
      />

      {/* Delete Confirmation Dialog */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-headline-md text-headline-md text-foreground mb-sm">Delete Habit?</h3>
            <p className="font-body-md text-body-md text-muted-foreground mb-lg">
              &ldquo;{deleteConfirm.name}&rdquo; and all its logs will be permanently removed.
            </p>
            <div className="flex justify-end gap-sm">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="px-sm py-xs rounded bg-destructive text-on-destructive font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
