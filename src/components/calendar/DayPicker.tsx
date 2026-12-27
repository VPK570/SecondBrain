import clsx from "clsx";
import { dateText, dayText, daysFrom, type dayMarks } from "@/lib/calendarLayout";

type Marks = ReturnType<typeof dayMarks>;

interface DayPickerProps {
  /** A Monday. */
  first: string;
  count: 7 | 42;
  selected: string;
  today: string;
  marks: Marks;
  onPick: (day: string) => void;
}

const weekday = (day: string) => dateText(day, { weekday: "short" });

/** A strip of one week, or a whole month in six rows, to jump to a day. */
export function DayPicker({ first, count, selected, today, marks, onPick }: DayPickerProps) {
  const days = daysFrom(first, count);
  const isMonth = count > 7;
  return (
    <div role="group" aria-label={isMonth ? "Month" : "Week"} className="grid grid-cols-7 gap-0.5 px-2.5 py-2">
      {isMonth &&
        days.slice(0, 7).map((day) => (
          <span key={day} aria-hidden="true" className="text-center font-pixel text-pixel-sm text-dim">
            {weekday(day)}
          </span>
        ))}
      {days.map((day) => {
        const isSelected = day === selected;
        const outside = isMonth && day.slice(0, 7) !== selected.slice(0, 7);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={isSelected}
            aria-current={day === today ? "date" : undefined}
            aria-label={dayName(day, today)}
            onClick={() => onPick(day)}
            className={clsx(
              "grid content-center justify-items-center gap-0.5 font-pixel text-pixel-sm outline-offset-[-3px]",
              isMonth ? "min-h-[46px]" : "min-h-[60px]",
              isSelected ? "bg-task text-on-fill" : "text-dim"
            )}
          >
            {!isMonth && weekday(day)}
            <span
              className={clsx(
                "text-[24px] leading-[1.1]",
                !isSelected && (day === today ? "text-task-ink underline decoration-[3px] underline-offset-4" : outside ? "text-dim" : "text-ink")
              )}
            >
              {Number(day.slice(8))}
            </span>
            <Dots mark={marks[day]} plain={isSelected} />
          </button>
        );
      })}
    </div>
  );
}

function Dots({ mark, plain }: { mark: Marks[string] | undefined; plain: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-1.5 gap-[3px]">
      {mark?.event && <i className={clsx("h-1.5 w-1.5", plain ? "bg-on-fill" : "bg-event")} />}
      {mark?.task && <i className={clsx("h-1.5 w-1.5", plain ? "bg-on-fill" : "bg-task")} />}
    </span>
  );
}

/** "Today, Sunday 27 December", for screen readers. */
export function dayName(day: string, today: string) {
  const full = dateText(day, { weekday: "long", day: "numeric", month: "long" });
  const short = dayText(day, today);
  return /\d/.test(short) ? full : `${short}, ${full}`;
}
