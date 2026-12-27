"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, type Kind } from "@/components/retro";
import type { Task } from "@/lib/queries";
import { clock } from "@/lib/taskWhen";
import {
  durationText,
  fractionLeft,
  taskMinutes,
  whatFits,
  type AgendaItem,
  type Day,
  type HeroView,
  type TaskItem,
} from "@/lib/timeline";
import { useNow } from "@/lib/useNow";

// What is on now or next, and what to do about it. The phone's card and the
// laptop's little world say the same things and only look different.

const POKES = [
  "Hey! That tickles.",
  "One small step counts.",
  "You have got this.",
  "I will keep the list. You do the thing.",
];
const POKE_MS = 3500;

export interface NowProps {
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

export interface NowInfo {
  label: string;
  title: string;
  detail?: ReactNode;
  /** What the creature says. */
  line: ReactNode;
  /** The creature was just tapped, so `line` is its answer. */
  poked: boolean;
  poke: () => void;
  item: AgendaItem | null;
  task: Task | null;
  kind: Kind;
  /** Time left, from 1 to 0. */
  fraction: number;
  next: AgendaItem | null;
  suggested: TaskItem | null;
  /** How many tasks fit in the free time. */
  fits: number;
  /** Suggest one, then the next one. */
  suggest: () => void;
  dismiss: () => void;
}

export function useNowInfo({ now, day, view, known }: Pick<NowProps, "now" | "day" | "view" | "known">): NowInfo {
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

  return {
    ...heading(view, suggested !== null, item, next, known, now),
    line,
    poked: poke.line !== "",
    poke: () => setPoke({ line: POKES[poke.count % POKES.length], count: poke.count + 1 }),
    item,
    task: item?.source === "task" ? item.task : null,
    kind: item?.source === "event" ? "event" : "task",
    fraction: ringFraction(view, item, now),
    next,
    suggested,
    fits: fits.length,
    suggest: () => setSuggestion((i) => (i === null ? 0 : i + 1)),
    dismiss: () => setSuggestion(null),
  };
}

export interface NowButtonsProps extends NowProps {
  info: NowInfo;
  /** Opens the full-screen focus page. With it, starting comes before finishing: that is what a laptop is for. */
  onFocus?: () => void;
}

export function NowButtons({ info, view, known, onFinish, onStart, onStop, onLater, onAdd, onFocus }: NowButtonsProps) {
  const { task, suggested } = info;
  if (view.mode === "focus" && onFocus) {
    return (
      <>
        <Button variant="main" icon="play" onClick={onFocus}>
          Back to focus
        </Button>
        {task && (
          <Button icon="check" onClick={() => onFinish(task)}>
            Done
          </Button>
        )}
        <Button icon="stop" onClick={onStop}>
          Stop
        </Button>
      </>
    );
  }
  if (view.mode === "focus") {
    return (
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
    );
  }
  if (suggested) {
    return (
      <>
        <Button variant="main" icon="play" onClick={() => onStart(suggested.task)}>
          Start
        </Button>
        {info.fits > 1 && <Button onClick={info.suggest}>Another</Button>}
        <Button onClick={info.dismiss}>Not now</Button>
      </>
    );
  }
  if (task) {
    const done = (
      <Button key="done" variant={onFocus ? "plain" : "main"} icon="check" onClick={() => onFinish(task)}>
        Done
      </Button>
    );
    const start = (
      <Button key="start" variant={onFocus ? "main" : "plain"} icon="play" onClick={() => onStart(task)}>
        Start
      </Button>
    );
    return (
      <>
        {onFocus ? [start, done] : [done, start]}
        <Button onClick={() => onLater(task)}>Later</Button>
      </>
    );
  }
  if (view.mode === "free" && known === "all") {
    return (
      <Button variant="main" onClick={info.suggest}>
        What fits now?
      </Button>
    );
  }
  if (view.mode === "clear" && known === "all") {
    return (
      <Button variant="main" icon="plus" onClick={onAdd}>
        Add something
      </Button>
    );
  }
  return null;
}

function heading(
  view: HeroView,
  suggested: boolean,
  item: AgendaItem | null,
  next: AgendaItem | null,
  known: NowProps["known"],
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

function restLine(view: HeroView, known: NowProps["known"]): string {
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

/** "12:04", or "1:02:04" from an hour on. */
export function timerText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(whole / 60);
  const rest = `${two(minutes % 60)}:${two(whole % 60)}`;
  return minutes < 60 ? `${minutes}:${two(whole % 60)}` : `${Math.floor(minutes / 60)}:${rest}`;
}

/** Ticks every second by itself, so the rest of the page doesn't have to. */
function Elapsed({ since }: { since: number }) {
  const now = useNow(1000);
  return <span className="tabular-nums">{timerText((now.getTime() - since) / 1000)} focused</span>;
}
