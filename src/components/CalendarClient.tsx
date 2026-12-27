"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Chip, Empty, IconButton, LoadState, Page, PageTop, Row, Section, Segmented } from "@/components/retro";
import { AllDayRow } from "@/components/calendar/AllDayRow";
import { CalendarNotice } from "@/components/calendar/CalendarNotice";
import { DayPicker, dayName } from "@/components/calendar/DayPicker";
import { useIsWide } from "@/components/calendar/hooks";
import { HourGrid } from "@/components/calendar/HourGrid";
import { ItemSheet, type SheetSubject } from "@/components/calendar/ItemSheet";
import { SlotSheet } from "@/components/calendar/SlotSheet";
import { Tray } from "@/components/calendar/Tray";
import { useDaySwipe } from "@/components/calendar/useDaySwipe";
import { useGridDrag, type DragItem, type Drop } from "@/components/calendar/useGridDrag";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import {
  createEvent,
  deleteEvent,
  updateEvent,
  useCalendar,
  useCalendarEvents,
  type CalendarItem,
} from "@/lib/calendarClient";
import { draftChanges, draftMinutes, draftSpan, draftTimes, newDraft, type Draft } from "@/lib/calendarDraft";
import { isRealDay, shiftDay } from "@/lib/calendarEvent";
import {
  dateText,
  dayMarks,
  daysFrom,
  dayText,
  hourRows,
  isOnDay,
  MONTH_DAYS,
  mondayOf,
  monthStart,
  nearbyMonth,
  shiftMonth,
  TASK_MINUTES,
  taskMinutes,
  timeText,
  toItems,
  whenText,
  type GridItem,
} from "@/lib/calendarLayout";
import { tasksWithoutTime, timedDueDate } from "@/lib/calendarSlots";
import { dayKey } from "@/lib/dates";
import { useTasks, type Task } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { createTask, moveTask } from "@/lib/taskActions";
import { useNow } from "@/lib/useNow";

type Mode = "day" | "week" | "month";

const MINUTE = 60_000;

export function CalendarClient() {
  const user = useUser();
  const wide = useIsWide();
  const now = useNow().getTime();
  const today = dayKey(new Date(now));

  // Search opens an event's day with /calendar?day=2026-12-30.
  const inAddress = useSearchParams().get("day");
  const asked = isRealDay(inAddress) ? inAddress : null;
  const [selected, setSelected] = useState(asked ?? today);
  const [mode, setMode] = useState<Mode | null>(null);
  const [scrollKey, setScrollKey] = useState(0);
  // A computer has the month at the side. A phone has no room for a week.
  const view: Mode = wide ? (mode === "day" ? "day" : "week") : mode === "month" ? "month" : "day";

  const tasks = useTasks(user.id);
  const calendar = useCalendar(monthStart(selected), MONTH_DAYS);
  // Near the end of a month the next one is loaded too, so swiping there doesn't wait.
  useCalendarEvents(monthStart(nearbyMonth(selected)), MONTH_DAYS);

  const items = useMemo(() => toItems(calendar.events, tasks.tasks), [calendar.events, tasks.tasks]);
  const days = useMemo(() => (view === "week" ? daysFrom(mondayOf(selected), 7) : [selected]), [view, selected]);
  const rows = useMemo(() => hourRows(days), [days]);
  const marks = useMemo(() => dayMarks(items, daysFrom(monthStart(selected), MONTH_DAYS)), [items, selected]);
  const waiting = useMemo(() => tasksWithoutTime(tasks.tasks, today, now), [tasks.tasks, today, now]);

  // ── Sheets ─────────────────────────────────────────────────────────

  const [subject, setSubject] = useState<SheetSubject | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const findTask = (id: string | null) => tasks.tasks.find((task) => task.id === id) ?? null;

  const openItem = useCallback((item: GridItem) => {
    if (item.kind === "task") setOpenTaskId(item.task.id);
    else setSubject({ type: "edit", event: item.event });
  }, []);
  const addAt = useCallback(
    (start: number) => setSubject({ type: "new", kind: "task", draft: newDraft(start, TASK_MINUTES) }),
    []
  );
  /** Brings back what was typed when saving failed, unless something else is open by now. */
  const offerAgain = (again: SheetSubject) => setSubject((current) => current ?? again);

  // ── Changes ────────────────────────────────────────────────────────

  function giveTime(task: Task, start: number) {
    const patch = {
      due_date: timedDueDate(start),
      // Planned for some day: that has to be the day it now happens on.
      ...(task.scheduled_for && { scheduled_for: dayKey(new Date(start)) }),
    };
    void moveTask(user.id, task, patch, `${task.title} set for ${whenText(start, today)}`);
  }

  async function add(kind: "task" | "event", draft: Draft) {
    setSubject(null);
    const title = draft.title.trim();
    const times = draftTimes(draft);
    const saved =
      kind === "event"
        ? await createEvent({ title, ...times, calendarId: draft.calendarId })
        : await createTask(
            user.id,
            draft.allDay
              ? { title, due_date: draft.startDay }
              : { title, due_date: timedDueDate(draftSpan(draft).start), estimated_minutes: draftMinutes(draft) },
            { successMsg: "Task added" }
          );
    if (!saved) offerAgain({ type: "new", kind, draft });
  }

  async function save(event: CalendarItem, draft: Draft, notifyGuests: boolean) {
    setSubject(null);
    const patch = draftChanges(event, draft);
    if (patch && !(await updateEvent(event, patch, { notifyGuests }))) offerAgain({ type: "edit", event, draft });
  }

  function remove(event: CalendarItem, notifyGuests: boolean) {
    setSubject(null);
    void deleteEvent(event, { notifyGuests });
  }

  function onDrop(dragged: DragItem, { start }: Drop) {
    const task = dragged.kind === "task" && findTask(dragged.key.slice(2));
    if (task) {
      if (new Date(task.due_date ?? 0).getTime() !== start) giveTime(task, start);
      return;
    }
    const item = items.find((i) => i.key === dragged.key);
    if (item?.kind !== "event" || item.start === start) return;
    const times = {
      start: new Date(start).toISOString(),
      end: new Date(start + dragged.minutes * MINUTE).toISOString(),
      allDay: false,
    };
    void updateEvent(item.event, times, { message: `${item.title} moved to ${whenText(start, today)}` });
  }

  // ── Moving around ──────────────────────────────────────────────────

  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const drag = useGridDrag({ rootRef, headerRef, gridRef, trayRef, rows, columns: days.length, onDrop });
  const swipe = useDaySwipe({
    slideRef,
    isBusy: drag.isDragging,
    onSwipe: (step) => setSelected((day) => shiftDay(day, step)),
  });

  useEffect(() => {
    if (inAddress === null) return;
    if (asked) {
      setSelected(asked);
      setMode((current) => (current === "month" ? "day" : current));
      setScrollKey((n) => n + 1);
    }
    // Taken out again, or following the same link a second time would do nothing.
    window.history.replaceState(null, "", window.location.pathname);
  }, [inAddress, asked]);

  // The hours scroll to a time of their own. A month starts at the top.
  useEffect(() => {
    const scroller = rootRef.current?.closest("main");
    if (view === "month" && scroller) scroller.scrollTop = 0;
  }, [view]);

  const goToday = () => {
    setSelected(today);
    setScrollKey((n) => n + 1);
  };
  const shift = (step: 1 | -1) =>
    setSelected((day) => (view === "month" ? shiftMonth(day, step) : shiftDay(day, step * 7)));
  const openDay = useCallback((day: string) => {
    setSelected(day);
    setMode("day");
  }, []);
  const unit = view === "month" ? "month" : "week";

  // ── Screen ─────────────────────────────────────────────────────────

  const placing = findTask(placingId);
  const placeFrom = selected > today ? new Date(`${selected}T00:00`).getTime() : now;
  const openPlacing = (task: Task) => setPlacingId(task.id);

  return (
    <div ref={rootRef} {...drag.rootProps}>
      <Page wide className="!pb-0 lg:grid lg:grid-cols-[minmax(0,1fr)_272px]">
        <div className="min-w-0">
          <header ref={headerRef} className="sticky top-0 z-20 border-b-3 border-line bg-bg">
            <PageTop title={dateText(selected, { month: "long", year: "numeric" })} />
            <div className="flex items-center justify-between gap-2 pl-[18px] pr-2">
              <Segmented
                label="View"
                value={view}
                options={
                  wide
                    ? [{ value: "day", label: "Day" }, { value: "week", label: "Week" }]
                    : [{ value: "day", label: "Day" }, { value: "month", label: "Month" }]
                }
                onChange={setMode}
              />
              <div className="flex items-center">
                <Chip onClick={goToday}>Today</Chip>
                <IconButton icon="left" label={`Previous ${unit}`} onClick={() => shift(-1)} />
                <IconButton icon="right" label={`Next ${unit}`} onClick={() => shift(1)} />
              </div>
            </div>
            {view === "week" ? (
              <WeekHeading days={days} today={today} onDay={openDay} />
            ) : (
              view === "day" && (
                <DayPicker first={mondayOf(selected)} count={7} {...{ selected, today, marks }} onPick={setSelected} />
              )
            )}
            {view !== "month" && (
              <AllDayRow days={days} items={items} onOpen={openItem} onPick={drag.pick} onDay={openDay} />
            )}
            <CalendarNotice calendar={calendar} tasks={tasks} />
          </header>

          <LoadState of={[{ ...tasks, stale: false }]}>
            {view === "month" ? (
              <>
                <DayPicker first={monthStart(selected)} count={42} {...{ selected, today, marks }} onPick={setSelected} />
                <DayList day={selected} today={today} items={items} onOpen={openItem} onShowHours={openDay} />
              </>
            ) : (
              <div className={clsx("overflow-x-clip", view === "day" && "touch-pan-y")} {...(view === "day" && swipe)}>
                <div ref={slideRef}>
                  <HourGrid
                    days={days}
                    dayNames={days.map((day) => dayName(day, today))}
                    rows={rows}
                    items={items}
                    now={now}
                    gridRef={gridRef}
                    headerRef={headerRef}
                    scrollKey={scrollKey}
                    dragging={drag.active}
                    onPick={drag.pick}
                    onOpen={openItem}
                    onAdd={addAt}
                  />
                </div>
              </div>
            )}
            {!wide && view === "day" && (
              <Tray trayRef={trayRef} tasks={waiting} onPick={drag.pick} onOpen={openPlacing} />
            )}
          </LoadState>
        </div>

        {wide && (
          <aside className="sticky top-0 h-[calc(100dvh-env(safe-area-inset-top,0px))] overflow-y-auto border-l-3 border-line pt-3">
            <DayPicker first={monthStart(selected)} count={42} {...{ selected, today, marks }} onPick={setSelected} />
            <Tray side tasks={waiting} onPick={drag.pick} onOpen={openPlacing} />
          </aside>
        )}
      </Page>

      {drag.active && (
        <div
          ref={drag.ghostRef}
          aria-hidden="true"
          className={clsx(
            "pointer-events-none fixed left-0 top-0 z-[70] max-w-[240px] truncate border-3 border-edge px-3 py-2 font-pixel text-pixel text-on-fill",
            drag.active.item.kind === "event" ? "bg-event" : "bg-task"
          )}
        >
          {drag.active.item.title}
        </div>
      )}

      <ItemSheet
        subject={subject}
        calendars={calendar.calendars}
        connected={calendar.connected}
        onClose={() => setSubject(null)}
        onAdd={add}
        onSave={save}
        onDelete={remove}
      />
      <SlotSheet
        task={placing}
        items={items}
        from={placeFrom}
        today={today}
        unsure={calendar.connected === null}
        onClose={() => setPlacingId(null)}
        onChoose={(task, start) => {
          setPlacingId(null);
          giveTime(task, start);
          setSelected(dayKey(new Date(start)));
        }}
        onOpenTask={(task) => {
          setPlacingId(null);
          setOpenTaskId(task.id);
        }}
      />
      <TaskDetailSheet task={findTask(openTaskId)} onClose={() => setOpenTaskId(null)} />
    </div>
  );
}

/** The names of the days above a week of hours. */
function WeekHeading({ days, today, onDay }: { days: string[]; today: string; onDay: (day: string) => void }) {
  return (
    <div className="ml-[66px] mr-4 flex py-1.5">
      {days.map((day) => (
        <button
          key={day}
          type="button"
          onClick={() => onDay(day)}
          aria-label={`Show ${dayName(day, today)}`}
          aria-current={day === today ? "date" : undefined}
          className={clsx(
            "min-h-[52px] min-w-0 flex-1 font-pixel text-pixel-sm outline-offset-[-3px]",
            day === today ? "bg-task text-on-fill" : "text-dim hover:bg-panel"
          )}
        >
          {dateText(day, { weekday: "short" })}
          <span className={clsx("block text-[22px] leading-none", day !== today && "text-ink")}>{Number(day.slice(8))}</span>
        </button>
      ))}
    </div>
  );
}

interface DayListProps {
  day: string;
  today: string;
  items: GridItem[];
  onOpen: (item: GridItem) => void;
  onShowHours: (day: string) => void;
}

/** One day as a list, under the month. */
function DayList({ day, today, items, onOpen, onShowHours }: DayListProps) {
  const list = items.filter((item) => isOnDay(item, day)).sort((a, b) => Number(b.allDay) - Number(a.allDay));
  const sub = (item: GridItem) => {
    if (item.kind === "event") return item.event.location ?? "Google Calendar";
    return item.allDay ? "Due that day" : `${taskMinutes(item.task)} min`;
  };
  return (
    <Section title={dayText(day, today)} action={<Chip onClick={() => onShowHours(day)}>Show hours</Chip>} className="pb-7">
      {list.length ? (
        list.map((item) => (
          <Row
            key={item.key}
            kind={item.kind}
            title={item.title}
            sub={sub(item)}
            at={item.allDay ? "All day" : timeText(item.start)}
            done={item.done}
            onOpen={() => onOpen(item)}
          />
        ))
      ) : (
        <Empty mon="tock">Nothing planned.</Empty>
      )}
    </Section>
  );
}
