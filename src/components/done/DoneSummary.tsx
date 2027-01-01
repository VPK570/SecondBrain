import { kinds, Mon } from "@/components/retro";
import { countOf, type DoneEntry, type Range } from "@/lib/done";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { dayName } from "@/lib/taskWhen";

const rangeText: Record<Range, string> = { today: "today", week: "this week", month: "this month" };

interface DoneSummaryProps {
  range: Range;
  /** In words, when it isn't the current one: "last week". */
  when?: string;
  days: string[];
  entries: DoneEntry[];
  streak: string | null;
}

/** The big number, the bars per day and what they stand for. */
export function DoneSummary({ range, when = rangeText[range], days, entries, streak }: DoneSummaryProps) {
  const tasks = countOf(entries, "task");
  const habits = countOf(entries, "habit");
  const key = (kind: "task" | "habit", text: string) => (
    <span className={`${kinds[kind].className} flex items-center gap-[7px]`}>
      <span className="h-3 w-3 bg-kind" />
      {text}
    </span>
  );
  return (
    <>
      <div className="flex items-end gap-3.5 px-5 pt-[18px]">
        <b className="font-title text-[104px] font-normal leading-[0.88] text-task-ink">{tasks + habits}</b>
        <span className="flex-1 font-pixel text-[25px] leading-[1.15]">
          finished
          <br />
          {when}
        </span>
        <Mon name="tikk" size={84} />
      </div>
      {range !== "today" && <Bars range={range} days={days} entries={entries} />}
      <div className="flex flex-wrap gap-4 px-5 pt-3 font-pixel text-pixel">
        {key("task", tasks === 1 ? "1 task" : `${tasks} tasks`)}
        {key("habit", habits === 1 ? "1 habit" : `${habits} habits`)}
      </div>
      {streak && <p className="px-5 pt-2 text-sub text-dim">{streak}</p>}
    </>
  );
}

/** Little bricks in the colour of the k-* class around them. */
const BRICKS = "w-full bg-[repeating-linear-gradient(0deg,rgb(var(--c))_0_8px,transparent_8px_10px)]";

function Bars({ range, days, entries }: { range: Range; days: string[]; entries: DoneEntry[] }) {
  const count = (day: string, type: "task" | "habit") => entries.filter((e) => e.day === day && e.type === type).length;
  const perDay = days.map((day) => ({ day, task: count(day, "task"), habit: count(day, "habit") }));
  const most = Math.max(1, ...perDay.map((d) => d.task + d.habit));
  const busiest = perDay.find((d) => d.task + d.habit === most);
  const label = busiest ? `Finished per day. The most was ${most}, on ${dayName(busiest.day)}.` : "Finished per day. Nothing yet.";
  return (
    <>
      <div role="img" aria-label={label} className={`flex h-[130px] items-end px-5 pt-5 ${range === "month" ? "gap-[2px]" : "gap-1"}`}>
        {perDay.map(({ day, task, habit }) => (
          <div key={day} className="flex h-full flex-1 flex-col justify-end gap-[2px]">
            <span className={`k-habit ${BRICKS}`} style={{ height: `${(habit / most) * 100}%` }} />
            <span className={`k-task ${BRICKS}`} style={{ height: `${(task / most) * 100}%` }} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mx-5 flex justify-between gap-1 border-t-3 border-line pt-1.5 font-pixel text-pixel-sm text-dim">
        {range === "week"
          ? days.map((day) => (
              <span key={day} className="flex-1 text-center">
                {parseLocalDate(day).toLocaleDateString("en-GB", { weekday: "short" })}
              </span>
            ))
          : [days[0], days[days.length - 1]].map((day) => (
              <span key={day}>{parseLocalDate(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
            ))}
      </div>
    </>
  );
}
