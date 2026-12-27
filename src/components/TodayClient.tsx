"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Chip, Empty, Icon, LoadState, Page, Section } from "@/components/retro";
import { useCapture } from "@/components/layout/shell-context";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { AgendaRow, type AgendaActions } from "@/components/today/AgendaRow";
import { CheckinCard } from "@/components/today/CheckinCard";
import { LaptopHome } from "@/components/today/LaptopHome";
import { LaterSheet } from "@/components/today/LaterSheet";
import { LoadNotes } from "@/components/today/LoadNotes";
import { NowCard } from "@/components/today/NowCard";
import { PlanSheet } from "@/components/today/PlanSheet";
import { Tiles } from "@/components/today/Tiles";
import { useToday } from "@/components/today/useToday";
import { WrapSheet } from "@/components/today/WrapSheet";
import { useCheckin, type Checkin } from "@/lib/checkin";
import { finishAssignment, moveTasks, reopenTask, tickHabit } from "@/lib/dayActions";
import {
  changesFor,
  leftovers,
  moveToDay,
  pickChanges,
  planCandidates,
  tomorrowKey,
  wrapChanges,
  type LaterChoice,
} from "@/lib/dayPlan";
import { dayKey } from "@/lib/dates";
import { doneEntries } from "@/lib/done";
import { startFocus, stopFocus } from "@/lib/focus";
import { GLANCE_DAYS } from "@/lib/glance";
import type { Task } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { clock } from "@/lib/taskWhen";
import { finishTask, moveTask, snoozeTask } from "@/lib/taskActions";
import type { AgendaItem } from "@/lib/timeline";
import { useIsWide } from "@/lib/useIsWide";
import { useNow } from "@/lib/useNow";
import { openZen } from "@/lib/zen";

/** Today: a list to scroll on a phone, and everything at a glance on a laptop. */
export function TodayClient() {
  const { id: userId } = useUser();
  const wide = useIsWide();
  const router = useRouter();
  const capture = useCapture();
  const now = useNow();
  const today = dayKey(now);
  const { lists, parts, known, day, running, view, rest } = useToday(userId, now, wide ? GLANCE_DAYS : 1);
  const { tasks } = lists;

  const [openId, setOpenId] = useState<string | null>(null);
  const [laterId, setLaterId] = useState<string | null>(null);
  const [hop, setHop] = useState(0);
  const [due, closeCheckin] = useCheckin(userId, now);
  const [sheet, setSheet] = useState<Checkin | null>(null);
  const taskById = (id: string | null) => tasks.rows.find((task) => task.id === id) ?? null;

  // A tapped notification opens /today?task=<id>: show that task, then clean the address.
  const asked = useSearchParams().get("task");
  useEffect(() => {
    if (!asked || !tasks.rows.some((task) => task.id === asked)) return;
    // Not history.state: with it, Next.js wouldn't notice, and the same notification would do nothing the next time.
    window.history.replaceState(null, "", window.location.pathname);
    setOpenId(asked);
  }, [asked, tasks.rows]);

  /** Finishing or putting off the task that is being timed also stops its timer. */
  function stopTimerOf(task: Task) {
    if (running && running.task_id === task.id) void stopFocus(userId, running);
  }

  function finish(task: Task) {
    setHop((n) => n + 1);
    stopTimerOf(task);
    void finishTask(userId, task);
  }

  function chooseLater(task: Task, choice: LaterChoice) {
    setLaterId(null);
    stopTimerOf(task);
    if (choice.until) void snoozeTask(userId, task, choice.until);
    else if (choice.patch) {
      const when = choice.at ? clock(choice.at) : choice.label.charAt(0).toLowerCase() + choice.label.slice(1);
      void moveTask(userId, task, choice.patch, `${task.title} moved to ${when}`);
    }
  }

  const actions: AgendaActions = {
    onToggle: (item) => {
      if (item.source === "task") {
        if (item.done) void reopenTask(userId, item.task);
        else finish(item.task);
      } else if (item.source === "habit") {
        if (!item.done) setHop((n) => n + 1);
        void tickHabit(userId, item.habit, today, item.log);
      } else if (item.source === "deadline" && item.assignment) {
        setHop((n) => n + 1);
        void finishAssignment(userId, item.assignment);
      }
    },
    onTomorrow: ({ task }) => {
      stopTimerOf(task);
      void moveTask(userId, task, moveToDay(task, tomorrowKey(now), now), `${task.title} moved to tomorrow`);
    },
    onOpen: (item) => {
      if (item.source === "task") setOpenId(item.task.id);
      else router.push({ event: "/calendar", habit: "/habits", deadline: "/study" }[item.source]);
    },
  };
  const rows = (items: AgendaItem[], late?: boolean) =>
    items.map((item) => <AgendaRow key={item.key} item={item} now={now} late={late} {...actions} />);

  function moveOverdue() {
    const changes = changesFor(day.overdue.map((item) => item.task), (task) => moveToDay(task, today, now));
    void moveTasks(userId, changes, `${changes.length} moved to today`);
  }

  const candidates = planCandidates(tasks.rows, day, now);
  const left = leftovers(day);
  const doneToday = doneEntries(
    {
      now,
      tasks: tasks.rows,
      habits: lists.habits.rows,
      logs: lists.logs.rows,
      focus: lists.focus.rows,
      study: lists.study.rows,
      subjects: lists.subjects.rows,
    },
    [today]
  );
  const offer =
    tasks.status !== "ready" ? null
    : due === "morning" ? candidates.length > 0
    : due === "evening" ? left.length + doneToday.length > 0
    : false;

  function closeSheet(kind: Checkin) {
    setSheet(null);
    closeCheckin(kind);
  }

  function savePlan(pickedIds: string[]) {
    closeSheet("morning");
    const changes = pickChanges(candidates, pickedIds, now);
    void moveTasks(userId, changes, pickedIds.length ? `${pickedIds.length} picked for today` : "Nothing picked for today");
  }

  function saveWrap(droppedIds: string[]) {
    closeSheet("evening");
    const moved = left.length - droppedIds.length;
    const message = [moved && `${moved} moved to tomorrow`, droppedIds.length && `${droppedIds.length} dropped`];
    void moveTasks(userId, wrapChanges(left, droppedIds, now), message.filter(Boolean).join(", "));
  }

  function start(task: Task) {
    void startFocus(userId, task);
    openZen(task.id);
  }

  const nothingYet = view.mode === "clear" && known === "all";
  const nowProps = {
    now,
    day: rest,
    view,
    known,
    hop,
    onFinish: finish,
    onStart: start,
    onStop: () => running && void stopFocus(userId, running),
    onLater: (task: Task) => setLaterId(task.id),
    onOpen: actions.onOpen,
    onAdd: () => capture.open(),
  };
  const checkin = (className?: string) =>
    due && offer && <CheckinCard kind={due} onOpen={() => setSheet(due)} onClose={() => closeCheckin(due)} className={className} />;

  const sheets = (
    <>
      <TaskDetailSheet task={taskById(openId)} onClose={() => setOpenId(null)} />
      <LaterSheet task={taskById(laterId)} now={now} onClose={() => setLaterId(null)} onChoose={chooseLater} />
      <PlanSheet
        open={sheet === "morning"}
        now={now}
        timed={day.upNext.filter((item) => item.start !== null)}
        candidates={candidates}
        onClose={() => setSheet(null)}
        onSave={savePlan}
      />
      <WrapSheet
        open={sheet === "evening"}
        done={doneToday}
        left={left}
        onClose={() => setSheet(null)}
        onSave={saveWrap}
      />
    </>
  );

  if (wide) {
    return (
      <>
        <LaptopHome
          {...nowProps}
          whole={day}
          lists={lists}
          parts={parts}
          onFocus={() => running && openZen(running.task_id)}
          onToggle={actions.onToggle}
          onOpenTask={(task) => setOpenId(task.id)}
          onMoveLate={moveOverdue}
          checkin={checkin("mb-1.5 mt-1")}
        />
        {sheets}
      </>
    );
  }

  return (
    <Page wide>
      <NowCard {...nowProps} />
      <Tiles day={day} lists={lists} />
      {checkin()}

      <LoadState of={[tasks]}>
        <LoadNotes parts={tasks.stale ? parts.filter((part) => !part.state.stale) : parts} />
        <Section title="Up next">
          {rest.upNext.length > 0 ? (
            rows(rest.upNext)
          ) : nothingYet ? (
            <Empty>A free day. Tap + when something comes up.</Empty>
          ) : (
            <p className="text-body-md text-dim">No more timed plans today.</p>
          )}
        </Section>
        {rest.anytime.length > 0 && <Section title="Any time today">{rows(rest.anytime)}</Section>}
        {rest.overdue.length > 0 && (
          <Section title="Overdue" tone="late" action={<Chip onClick={moveOverdue}>Move all to today</Chip>}>
            {rows(rest.overdue, true)}
          </Section>
        )}
        {rest.earlier.length > 0 && <Section title="Finished earlier">{rows(rest.earlier)}</Section>}
        <Section>
          <Link
            href="/done"
            className="mt-2.5 flex min-h-[52px] items-center justify-between border-t-3 border-line font-pixel text-[21px]"
          >
            See everything you finished
            <Icon name="right" />
          </Link>
        </Section>
      </LoadState>

      {sheets}
    </Page>
  );
}
