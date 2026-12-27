"use client";

import { memo, useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";
import clsx from "clsx";
import { Icon, kinds } from "@/components/retro";
import { isUnsaved } from "@/lib/calendarClient";
import {
  daySpan,
  hourText,
  isOnDay,
  lineAt,
  placeItems,
  timeText,
  type GridItem,
  type HourRow,
  type Placed,
} from "@/lib/calendarLayout";
import { HOUR_PX, type DragItem, type Drop } from "./useGridDrag";

const HOUR = 3_600_000;

interface HourGridProps {
  days: string[];
  /** Names for screen readers, one for each day. */
  dayNames: string[];
  rows: HourRow[];
  items: GridItem[];
  now: number;
  gridRef: RefObject<HTMLDivElement | null>;
  headerRef: RefObject<HTMLElement | null>;
  /** Goes up to scroll to the current time again. */
  scrollKey: number;
  dragging: { item: DragItem; drop: Drop | null } | null;
  onPick: (event: PointerEvent, item: DragItem) => void;
  onOpen: (item: GridItem) => void;
  /** An empty place was tapped. */
  onAdd: (start: number) => void;
}

/** The hours of one day, or of several next to each other. */
export function HourGrid(props: HourGridProps) {
  const { days, dayNames, rows, items, now, gridRef, headerRef, scrollKey, dragging, onPick, onOpen, onAdd } = props;
  const today = days.findIndex((day) => {
    const { start, end } = daySpan(day);
    return now >= start && now < end;
  });

  // Where to look first: an hour before now, or the first thing of another day.
  useEffect(() => {
    const scroller = gridRef.current?.closest("main");
    const header = headerRef.current;
    if (!scroller || !gridRef.current || !header) return;
    const first = items.filter((item) => !item.allDay && days.some((day) => isOnDay(item, day)));
    const line = today >= 0 ? lineAt(rows, today, now) - 1 : first.length ? lineAt(rows, 0, first[0].start) - 0.5 : 7;
    const gap = gridRef.current.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    scroller.scrollTop += gap + Math.max(0, line) * HOUR_PX - 12;
    // Only when it opens or is asked to: it must not jump while someone reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey]);

  // One stop for the Tab key. The arrow keys go from hour to hour.
  const [stop, setStop] = useState(() => `${Math.max(0, today)}:${Math.min(9, rows.length - 1)}`);
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const spot = (event.target as HTMLElement).getAttribute("data-spot");
    const move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (!spot || !move) return;
    const { 0: column, 1: row } = spot.split(":").map(Number);
    const next = event.currentTarget.querySelector<HTMLElement>(`[data-spot="${column + move[0]}:${row + move[1]}"]`);
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  const labels = rows.map((row) => row.find((start) => start !== null) ?? 0);

  return (
    <div className="relative ml-[66px] mr-4 mt-3" style={{ height: rows.length * HOUR_PX + 20 }}>
      <div aria-hidden="true">
        {labels.map((start, i) => (
          <span
            key={i}
            style={{ top: i * HOUR_PX - 11 }}
            className="absolute right-[calc(100%+10px)] whitespace-nowrap font-pixel text-pixel-sm text-dim"
          >
            {hourText(start)}
          </span>
        ))}
      </div>
      <div ref={gridRef} onKeyDown={onKeyDown} className="flex" style={{ height: rows.length * HOUR_PX }}>
        {days.map((day, column) => (
          <Column
            key={day}
            day={day}
            column={column}
            name={days.length > 1 ? dayNames[column] : ""}
            narrow={days.length > 1}
            rows={rows}
            items={items}
            nowLine={column === today ? lineAt(rows, column, now) : null}
            drop={dragging?.drop?.column === column ? dragging.drop : null}
            dragged={dragging?.item ?? null}
            stop={stop}
            onStop={setStop}
            onPick={onPick}
            onOpen={onOpen}
            onAdd={onAdd}
          />
        ))}
      </div>
    </div>
  );
}

interface ColumnProps {
  day: string;
  column: number;
  name: string;
  narrow: boolean;
  rows: HourRow[];
  items: GridItem[];
  nowLine: number | null;
  drop: Drop | null;
  dragged: DragItem | null;
  stop: string;
  onStop: (spot: string) => void;
  onPick: HourGridProps["onPick"];
  onOpen: HourGridProps["onOpen"];
  onAdd: HourGridProps["onAdd"];
}

const Column = memo(function Column(props: ColumnProps) {
  const { day, column, name, narrow, rows, items, nowLine, drop, dragged, stop, onStop, onPick, onOpen, onAdd } = props;
  const placed = useMemo(
    () => placeItems(items.filter((item) => !item.allDay && isOnDay(item, day)), rows, column),
    [items, day, rows, column]
  );
  const startOfDay = daySpan(day).start;

  /** The upper half of an hour adds on the hour, the lower half at half past. */
  function add(event: MouseEvent, start: number) {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const fromKeyboard = event.detail === 0;
    onAdd(!fromKeyboard && event.clientY > top + height / 2 ? start + HOUR / 2 : start);
  }

  function pick(event: PointerEvent, item: GridItem, top: number) {
    if (!canMove(item)) return;
    // Measured from its real start, which may be on the day before.
    const under = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const shownStart = Math.max(item.start, startOfDay);
    onPick(event, {
      key: item.key,
      title: item.title,
      kind: item.kind,
      minutes: (item.end - item.start) / 60_000,
      grab: shownStart - item.start + (under / HOUR_PX) * HOUR,
      startsBefore: item.start < startOfDay && top === 0,
    });
  }

  return (
    <div className={clsx("relative min-w-0 flex-1", narrow && "border-l-2 border-rule first:border-l-0")}>
      {rows.map((row, i) => {
        const start = row[column];
        const spot = `${column}:${i}`;
        const line = "absolute inset-x-0 border-t-2 border-dotted border-rule";
        // The clocks skip this hour on this day.
        if (start === null) return <span key={i} aria-hidden="true" className={clsx(line, "bg-panel")} style={{ top: i * HOUR_PX, height: HOUR_PX }} />;
        return (
          <button
            key={i}
            type="button"
            data-spot={spot}
            tabIndex={spot === stop ? 0 : -1}
            onFocus={() => onStop(spot)}
            onClick={(event) => add(event, start)}
            aria-label={`Add at ${hourText(start)}${name && `, ${name}`}`}
            style={{ top: i * HOUR_PX, height: HOUR_PX }}
            className={clsx(line, "block outline-offset-[-3px] hover:bg-panel-low")}
          />
        );
      })}
      {placed.map((p) => (
        <Block key={p.item.key} placed={p} narrow={narrow} lifted={dragged?.key === p.item.key} onPick={pick} onOpen={onOpen} />
      ))}
      {nowLine !== null && (
        <div aria-hidden="true" style={{ top: nowLine * HOUR_PX - 1 }} className="pointer-events-none absolute -left-2 right-0 z-[1] h-[3px] bg-late">
          <span className="absolute -left-[5px] -top-1 h-[11px] w-[11px] bg-late" />
        </div>
      )}
      {drop && dragged && <DropMark rows={rows} drop={drop} dragged={dragged} />}
    </div>
  );
});

/** Events of others, finished tasks and events still being saved stay where they are. */
function canMove(item: GridItem) {
  return item.kind === "task" ? !item.done : !item.event.lock && !isUnsaved(item.event);
}

interface BlockProps {
  placed: Placed<GridItem>;
  narrow: boolean;
  /** Being dragged. */
  lifted: boolean;
  onPick: (event: PointerEvent, item: GridItem, top: number) => void;
  onOpen: (item: GridItem) => void;
}

function Block({ placed, narrow, lifted, onPick, onOpen }: BlockProps) {
  const { item, top, height, lane, lanes } = placed;
  const times = `${timeText(item.start)} to ${timeText(item.end)}`;
  const saving = item.kind === "event" && isUnsaved(item.event);
  const grip = canMove(item) && !narrow && lanes < 3;
  return (
    <button
      type="button"
      disabled={saving}
      onClick={() => onOpen(item)}
      onPointerDown={(event) => onPick(event, item, top)}
      aria-label={`${item.title}, ${kinds[item.kind].label.toLowerCase()}${item.done ? ", done" : ""}, ${times}`}
      style={{
        top: top * HOUR_PX,
        height: height * HOUR_PX,
        left: `${(lane / lanes) * 100}%`,
        width: `${100 / lanes}%`,
      }}
      className={clsx(
        kinds[item.kind].className,
        "absolute z-[2] block select-none text-left text-on-fill",
        // Short blocks are easier to hit than they look.
        height < 0.7 && "after:absolute after:inset-x-0 after:-inset-y-1.5",
        lifted && "opacity-40"
      )}
    >
      <span
        className={clsx(
          "block h-full w-full overflow-hidden border-3 border-edge bg-kind font-bold leading-[1.2]",
          narrow || lanes > 2 ? "px-1.5 text-[13px]" : "px-2.5 text-[15px]",
          grip && "pr-10",
          height < 0.7 ? "flex items-center" : "py-1",
          item.done && "line-through opacity-55",
          saving && "opacity-70"
        )}
      >
        <span className={height < 1 ? "block truncate" : "line-clamp-2 break-words"}>{item.title}</span>
        {height >= 0.75 && (
          <span className="block truncate text-[13px] font-medium">{narrow ? timeText(item.start) : times}</span>
        )}
      </span>
      {grip && (
        <span aria-hidden="true" className="absolute inset-y-0 right-0 grid w-10 place-items-center">
          <Icon name="grip" size={18} />
        </span>
      )}
    </button>
  );
}

/** Where it lands when let go. */
function DropMark({ rows, drop, dragged }: { rows: HourRow[]; drop: Drop; dragged: DragItem }) {
  const top = lineAt(rows, drop.column, drop.start);
  const bottom = lineAt(rows, drop.column, drop.start + dragged.minutes * 60_000);
  return (
    <div
      style={{ top: top * HOUR_PX, height: Math.max(bottom - top, 0.5) * HOUR_PX }}
      className={clsx(
        kinds[dragged.kind].className,
        "pointer-events-none absolute inset-x-0 z-[4] overflow-hidden border-3 border-dashed border-kind-ink bg-bg/90 px-2 font-pixel text-pixel text-ink"
      )}
    >
      {timeText(drop.start)}
    </div>
  );
}
