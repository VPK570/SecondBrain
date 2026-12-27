"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Button, Icon, Mon, type MonName } from "@/components/retro";
import { useDialog } from "@/components/retro/useDialog";
import { timerText } from "@/components/today/now";
import { starSpot, type FocusPlan } from "@/lib/glance";
import type { ChecklistItem } from "@/lib/queries";

/** The buttons fade when nothing has moved for this long. */
const IDLE_MS = 4000;
/** Enough for the longest a timer can run. */
const MAX_STARS = 240;

export interface ZenProps {
  title: string;
  /** Milliseconds: when the timer started. */
  since: number;
  plan: FocusPlan;
  steps: ChecklistItem[];
  /** What is next in the day, as a sentence. */
  next: string | null;
  /** Missing when the task is gone: then there is only a timer to stop. */
  onDone?: () => void;
  onStop: () => void;
  /** Back to the page. The timer keeps running. */
  onLeave: () => void;
  onSteps: (steps: ChecklistItem[]) => void;
}

/**
 * The whole screen for one task. The campfire burns down over the time the task
 * should take, and a star comes out for every minute.
 */
export function Zen({ title, since, plan, steps, next, onDone, onStop, onLeave, onSteps }: ZenProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const idle = useIdle();
  const seconds = useSecondsSince(since);
  useDialog(panelRef, true, onLeave);

  // Visible in the tab while you work in another one.
  useEffect(() => {
    const before = document.title;
    return () => {
      document.title = before;
    };
  }, []);
  useEffect(() => {
    document.title = `${timerText(seconds)} ${title}`;
  }, [seconds, title]);

  const minutes = Math.floor(seconds / 60);
  const left = Math.round((plan.end - since) / 1000) - seconds;
  const over = left <= 0;
  const part = left / (plan.minutes * 60);
  const fire: MonName = part > 0.6 ? "fire3" : part > 0.2 ? "fire2" : "fire1";

  let note = minutes === 1 ? "1 star out" : `${minutes} stars out`;
  if (over) note = showLeft ? "over the time you planned" : "The fire is down. That was the time you planned.";
  else if (showLeft) note = `left ${plan.text}`;
  else if (minutes < 1) note = "A star comes out for every minute";

  const calm = clsx(
    "transition-opacity duration-500 [&:has(:focus-visible)]:opacity-100",
    idle && "pointer-events-none opacity-0"
  );

  return createPortal(
    <div
      ref={panelRef}
      data-theme="dark"
      role="dialog"
      aria-modal="true"
      aria-label={`Focus on ${title}`}
      tabIndex={-1}
      className={clsx("fixed inset-0 z-40 flex animate-fade-in flex-col overflow-hidden bg-black text-ink outline-none", idle && "cursor-none")}
    >
      <Stars count={Math.min(MAX_STARS, minutes)} />

      <div className={clsx("relative flex shrink-0 justify-end p-[19px] pb-0", calm)}>
        <Button icon="x" onClick={onLeave}>
          Leave, keep timing
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="line-clamp-2 max-w-[26ch] break-words font-title text-[clamp(24px,min(3.2vw,5vh),42px)] leading-[1.1]">{title}</h1>
        <button
          type="button"
          onClick={() => setShowLeft((on) => !on)}
          title={showLeft ? "Show the time spent" : "Show the time left"}
          className="font-pixel text-[clamp(96px,min(19vw,28vh),250px)] tabular-nums leading-[0.95]"
        >
          {timerText(showLeft ? Math.abs(left) : seconds)}
        </button>
        <p className="font-pixel text-pixel text-dim">{note}</p>
        {steps.length > 0 && (
          <ul className={clsx("mt-3 grid max-h-[30vh] justify-items-start overflow-y-auto px-1", calm)}>
            {steps.map((step) => (
              <li key={step.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={step.done}
                  onClick={() => onSteps(steps.map((other) => (other === step ? { ...step, done: !step.done } : other)))}
                  className="flex min-h-[44px] items-center gap-3.5 text-left text-body-lg font-semibold"
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      "pixel-box tick ml-[3px] grid h-[18px] w-[18px] shrink-0 place-items-center",
                      step.done ? "tick-on text-on-fill" : "text-transparent"
                    )}
                  >
                    <Icon name="check" size={14} weight={4} />
                  </span>
                  <span className={clsx("break-words", step.done && "text-dim line-through decoration-2")}>{step.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Camp fire={fire} />

      <div className="relative shrink-0 border-t-[6px] border-glow bg-soil px-6 pb-5 pt-9">
        <div className={clsx("flex min-h-[52px] flex-wrap items-center justify-center gap-4", calm)}>
          {onDone && (
            <Button variant="main" icon="check" onClick={onDone}>
              Done
            </Button>
          )}
          <Button variant={onDone ? "plain" : "main"} icon="stop" onClick={onStop}>
            Stop
          </Button>
          {next && <p className="font-pixel text-pixel text-dim">{next}</p>}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Tikk rests while you work. */
function Camp({ fire }: { fire: MonName }) {
  return (
    <div aria-hidden="true" className="relative z-10 -mb-7 flex shrink-0 items-end justify-center gap-7">
      <Mon name="tikkRest" size={104} className="mb-1 animate-bob" />
      <Mon name={fire} size={112} className="animate-flicker" />
    </div>
  );
}

function Stars({ count }: { count: number }) {
  // Only a star that comes out while you watch twinkles.
  const first = useRef(count);
  return (
    <div aria-hidden="true" className="absolute inset-0">
      {Array.from({ length: count }, (_, i) => {
        const { left, top } = starSpot(i);
        return (
          <i
            key={i}
            className={clsx("absolute h-1 w-1 bg-white", i % 3 !== 0 && "opacity-55", i >= first.current && "animate-star-out")}
            style={{ left: `${left}%`, top: `${top * 0.62}%` }}
          />
        );
      })}
    </div>
  );
}

/** Whole seconds since a moment. It keeps counting while the tab is hidden, for the tab's title. */
function useSecondsSince(since: number): number {
  const read = () => Math.max(0, Math.floor((Date.now() - since) / 1000));
  const [seconds, setSeconds] = useState(read);
  useEffect(() => {
    const update = () => setSeconds(Math.max(0, Math.floor((Date.now() - since) / 1000)));
    update();
    // More often than once a second, so none is skipped. An unchanged number renders nothing.
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [since]);
  return seconds;
}

/** True when nobody has touched the mouse or the keyboard for a while. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    const events = ["pointermove", "pointerdown", "keydown"];
    events.forEach((name) => window.addEventListener(name, wake));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, wake));
    };
  }, []);
  return idle;
}
