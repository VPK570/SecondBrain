import type { PointerEvent } from "react";
import clsx from "clsx";
import { kinds } from "@/components/retro";
import { isOnDay, taskMinutes, type GridItem } from "@/lib/calendarLayout";
import type { DragItem } from "./useGridDrag";

interface AllDayRowProps {
  days: string[];
  items: GridItem[];
  onOpen: (item: GridItem) => void;
  onPick: (event: PointerEvent, item: DragItem) => void;
  /** Opens a day whose list didn't fit. */
  onDay: (day: string) => void;
}

/** How many fit under a day of the week view. */
const FIT = 2;

/** Things without a time, above the hours. Nothing at all when there are none. */
export function AllDayRow({ days, items, onOpen, onPick, onDay }: AllDayRowProps) {
  const perDay = days.map((day) => items.filter((item) => item.allDay && isOnDay(item, day)));
  if (perDay.every((list) => !list.length)) return null;
  const week = days.length > 1;

  const chip = (item: GridItem) => (
    <button
      key={item.key}
      type="button"
      onClick={() => onOpen(item)}
      onPointerDown={(event) => {
        if (item.kind !== "task" || item.done) return;
        onPick(event, { key: item.key, title: item.title, kind: "task", minutes: taskMinutes(item.task), grab: 0 });
      }}
      aria-label={`${item.title}, all-day ${kinds[item.kind].label.toLowerCase()}${item.done ? ", done" : ""}`}
      className={clsx(kinds[item.kind].className, "flex select-none items-center", week ? "h-8 w-full" : "h-11 max-w-[230px] shrink-0 touch-pan-x")}
    >
      <span
        className={clsx(
          "block w-full truncate border-3 border-edge bg-kind py-0.5 text-left font-bold text-on-fill",
          week ? "px-1.5 text-[13px]" : "px-2.5 text-[15px]",
          item.done && "line-through opacity-55"
        )}
      >
        {item.title}
      </span>
    </button>
  );

  return (
    <div className="flex items-center border-t-2 border-dotted border-rule pb-0.5">
      <span className="w-[66px] shrink-0 pr-2.5 text-right font-pixel text-pixel-sm text-dim">All day</span>
      {week ? (
        <div className="mr-4 flex min-w-0 flex-1 self-stretch">
          {perDay.map((list, i) => (
            <div key={days[i]} className="min-w-0 flex-1 border-l-2 border-rule px-0.5 first:border-l-0">
              {list.slice(0, list.length > FIT + 1 ? FIT : FIT + 1).map(chip)}
              {list.length > FIT + 1 && (
                <button type="button" onClick={() => onDay(days[i])} className="h-8 px-1.5 font-pixel text-pixel-sm text-dim hover:text-ink">
                  {list.length - FIT} more
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto pr-4">{perDay[0].map(chip)}</div>
      )}
    </div>
  );
}
