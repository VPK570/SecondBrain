"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, Hero, kinds, SearchButton, TimeRing, type Kind } from "@/components/retro";
import { clock } from "@/lib/taskWhen";
import { durationText, fractionLeft, taskMinutes, whatFits, type AgendaItem, type Day, type HeroView } from "@/lib/timeline";
import { useNow } from "@/lib/useNow";
import type { Task } from "@/lib/queries";

const POKES = [
  "Hey! That tickles.",
  "One small step counts.",
  "You have got this.",
  "I will keep the list. You do the thing.",
];
const POKE_MS = 3500;

export interface NowCardProps {
  now: Date;
  day: Day;
  view: HeroView;
  /** loading: lists are on their way. partial: some of them failed, so it can't say the day is done. */
  known: "loading" | "partial" | "all";
  /** Goes up when something gets finished: the creature hops. */
  hop: number;
  onFinish: (task: Task) => void;
  onStart: (task: Task) => void;
  onStop: () => void;
  onLater: (task: Task) => void;
  onOpen: (item: AgendaItem) => void;
  onAdd: () => void;
}

/** The dark card at the top of Today: what is on now or next, and what to do about it. */
export function NowCard({ now, day, view, known, hop, onFinish, onStart, onStop, onLater, onOpen, onAdd }: NowCardProps) {
  // Which of the tasks that fit is shown. Null until "What fits now?" is tapped.
  const [suggestion, setSuggestion] = useState<number | null>(null);
  const [poke, setPoke] = useState({ line: "", count: 0 });
  useEffect(() => {
    if (!poke.line) return;
    const timer = setTimeout(() => setPoke({ ...poke, line: "" }), POKE_MS);
    return () => clearTimeout(timer);
  }, [poke]);

  const { next } = day;
  const fits = view.mode === "free" ? whatFits(day, view.minutes) : [];
  const suggested = suggestion === null || !fits.length ? null : fits[suggestion % fits.length];
  const item = "item" in view ? view.item : suggested;
  const task = item?.source === "task" ? item.task : null;
  const kind: Kind = item?.source === "event" ? "event" : "task";
  const { label, title, detail } = heading(view, suggested !== null, item, next, known, now);

  let line: ReactNode = restLine(view, known);
  if (suggestion !== null && view.mode === "free" && !fits.length) line = "Nothing short enough fits. Take a break.";
  else if (next && !(view.mode === "free" && known !== "all")) {
    line = (
      <>
        <b>{next.title}</b> is next, at {timeText(next.start!)}.
      </>
    );
  }
  if (poke.line) line = poke.line;

  const titleText = <span className="line-clamp-3 break-words">{title}</span>;
  return (
    <Hero>
      <div className="flex items-center justify-between font-pixel text-[19px] leading-[1.2]">
        <span className="-ml-2 bg-bg px-2 py-[3px]">
          {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" }).replace(",", "")}, {clock(now)}
        </span>
        <SearchButton className="bg-bg" />
      </div>

      <div className="grid min-h-[148px] grid-cols-[minmax(0,1fr)_148px] items-center gap-2">
        <div>
          <p className="font-pixel text-[19px] leading-[1.2] text-task-ink">{label}</p>
          <h1 className="mb-1.5 mt-[3px] font-title text-[clamp(32px,9.4vw,38px)] leading-[1.06]">
            {item ? (
              <button type="button" onClick={() => onOpen(item)} className="block w-full text-left uppercase">
                {titleText}
              </button>
            ) : (
              titleText
            )}
          </h1>
          {detail && <p className="font-pixel text-pixel-lg">{detail}</p>}
        </div>
        <TimeRing
          fraction={ringFraction(view, item, now)}
          mon={kinds[kind].mon}
          hop={hop}
          label={`Say hello to ${kinds[kind].monName}`}
          onPoke={() => setPoke({ line: POKES[poke.count % POKES.length], count: poke.count + 1 })}
        />
      </div>

      <div className="mx-[3px] mt-3 flex flex-wrap gap-3 empty:hidden">
        {view.mode === "focus" ? (
          <>
            {task && (
              <Button variant="main" icon="check" onClick={() => onFinish(task)}>
                Done
              </Button>
            )}
            <Button variant={task ? "plain" : "main"} icon="stop" onClick={onStop}>
              Stop
            </Button>
            {task && <Button onClick={() => onLater(task)}>Later</Button>}
          </>
        ) : suggested ? (
          <>
            <Button variant="main" icon="play" onClick={() => onStart(suggested.task)}>
              Start
            </Button>
            {fits.length > 1 && <Button onClick={() => setSuggestion((i) => (i ?? 0) + 1)}>Another</Button>}
            <Button onClick={() => setSuggestion(null)}>Not now</Button>
          </>
        ) : task ? (
          <>
            <Button variant="main" icon="check" onClick={() => onFinish(task)}>
              Done
            </Button>
            <Button icon="play" onClick={() => onStart(task)}>
              Start
            </Button>
            <Button onClick={() => onLater(task)}>Later</Button>
          </>
        ) : view.mode === "free" && known === "all" ? (
          <Button variant="main" onClick={() => setSuggestion(0)}>
            What fits now?
          </Button>
        ) : view.mode === "clear" && known === "all" ? (
          <Button variant="main" icon="plus" onClick={onAdd}>
            Add something
          </Button>
        ) : null}
      </div>

      <TalkBox who={kinds[kind].monName} onOpen={next && !poke.line ? () => onOpen(next) : undefined}>
        {line}
      </TalkBox>
    </Hero>
  );
}

function TalkBox({ who, onOpen, children }: { who: string; onOpen?: () => void; children: ReactNode }) {
  const look =
    "pixel-box pixel-task mx-[3px] mt-4 block min-h-[46px] w-[calc(100%-6px)] bg-white px-3 py-[9px] text-left font-pixel text-[19px] leading-[1.3] text-on-fill";
  const text = (
    <span className="line-clamp-2 break-words">
      {who}: {children}
    </span>
  );
  if (!onOpen) return <p className={look}>{text}</p>;
  return (
    <button type="button" onClick={onOpen} className={look}>
      {text}
    </button>
  );
}

function heading(
  view: HeroView,
  suggested: boolean,
  item: AgendaItem | null,
  next: AgendaItem | null,
  known: NowCardProps["known"],
  now: Date
): { label: string; title: string; detail?: ReactNode } {
  if (view.mode === "focus") return { label: "Now", title: view.title, detail: <Elapsed since={view.since} /> };
  if (view.mode === "now") {
    const left = Math.ceil((view.item.end! - now.getTime()) / 60_000);
    return { label: "Now", title: view.item.title, detail: `${durationText(left)} left` };
  }
  if (item?.source === "task") {
    return {
      label: suggested ? "This fits" : "Next up",
      title: item.title,
      detail: item.task.estimated_minutes ? `About ${durationText(taskMinutes(item.task))}` : undefined,
    };
  }
  // With a list missing, nobody can promise that the time until then is free.
  if (view.mode === "free" && known !== "all" && next) return { label: "Next up", title: next.title, detail: timeText(next.start!) };
  if (view.mode === "free") return { label: "Free time", title: `${durationText(view.minutes)} to play with` };
  if (known === "loading") return { label: "Today", title: "One moment" };
  if (known === "partial") return { label: "Today", title: "Your day" };
  if (view.mode === "left") return { label: "Free time", title: view.count === 1 ? "1 thing left" : `${view.count} things left` };
  if (view.mode === "done") return { label: "Free time", title: "All done" };
  return { label: "Free time", title: "All clear" };
}

/** "9:00 am", kept on one line. */
const timeText = (ms: number) => clock(new Date(ms)).replace(" ", "\u00a0");

function restLine(view: HeroView, known: NowCardProps["known"]): string {
  if (view.mode === "focus" || view.mode === "now") return "Nothing else has a time today.";
  if (known === "loading") return "Getting your day.";
  if (view.mode === "pick") return "Nothing else has a time today, so pick what suits you.";
  if (known === "partial") return "Some of your day didn't load.";
  if (view.mode === "done") return "That was everything for today. Nice work.";
  if (view.mode === "clear") return "Nothing is planned for today.";
  return "Nothing else has a time today.";
}

function ringFraction(view: HeroView, item: AgendaItem | null, now: Date): number {
  if (view.mode === "focus" && item?.source === "task" && (item.end === null || item.end <= now.getTime())) {
    // No time slot to count down, so count down its estimate.
    return 1 - (now.getTime() - view.since) / (taskMinutes(item.task) * 60_000);
  }
  return (view.mode === "focus" || view.mode === "now") && item ? fractionLeft(item, now.getTime()) : 1;
}

/** Ticks every second by itself, so the rest of the page doesn't have to. */
function Elapsed({ since }: { since: number }) {
  const now = useNow(1000);
  const seconds = Math.max(0, Math.floor((now.getTime() - since) / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  const time = minutes < 60 ? `${minutes}:${two(seconds % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
  return <span className="tabular-nums">{time} focused</span>;
}
