"use client";

import { useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import clsx from "clsx";
import { Icon } from "./Icon";
import { kinds, type Kind } from "./kinds";

export interface RowProps {
  kind: Kind;
  title: string;
  /** Small grey line under the title. */
  sub?: ReactNode;
  /** Right-hand side, in the kind's colour: a time or a date. */
  at?: ReactNode;
  done?: boolean;
  /** Finish or reopen. Without it there is a coloured bar in place of the check box, as for events. */
  onToggle?: () => void;
  /** Tapping the title. */
  onOpen?: () => void;
  /** One line, for a list seen at a glance. */
  dense?: boolean;
  className?: string;
}

/** One task, event, habit or note in a list. */
export function Row({ className, ...row }: RowProps) {
  // Lines the check box up with the section's title.
  return <RowBody {...row} className={clsx("-mx-1.5", className)} />;
}

function RowBody({ kind, title, sub, at, done, onToggle, onOpen, dense, className }: RowProps) {
  const text = (
    <>
      <span
        className={clsx("block text-row", dense ? "truncate" : "break-words", done && "text-dim line-through decoration-2")}
      >
        {title}
      </span>
      {sub && !dense && <span className="block text-sub text-dim">{sub}</span>}
    </>
  );

  return (
    <div
      className={clsx(
        kinds[kind].className,
        "grid items-center px-1.5",
        dense && !onToggle ? "grid-cols-[20px_minmax(0,1fr)_auto]" : "grid-cols-[44px_minmax(0,1fr)_auto]",
        dense ? "min-h-[44px] gap-1.5" : "min-h-[56px] gap-2.5 py-0.5",
        className
      )}
    >
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-label={`${done ? "Reopen" : "Finish"} ${title}`}
          className="grid h-11 w-11 place-items-center"
        >
          <span
            className={clsx(
              "pixel-box tick grid place-items-center",
              kind === "habit" ? "h-5 w-5 rotate-45" : "h-[22px] w-[22px]",
              done ? "tick-on text-on-fill" : "text-transparent"
            )}
          >
            <Icon name="check" size={18} weight={4} className={kind === "habit" ? "-rotate-45" : undefined} />
          </span>
        </button>
      ) : (
        <span aria-hidden="true" className={clsx("grid h-11 place-items-center", !dense && "w-11")}>
          <span className={clsx("h-[30px] w-2 bg-kind", dense && "justify-self-start")} />
        </span>
      )}
      {onOpen ? (
        <button type="button" onClick={onOpen} className="block min-h-[44px] w-full min-w-0 py-[5px] text-left">
          {text}
        </button>
      ) : (
        <div className="min-w-0 py-[5px]">{text}</div>
      )}
      {at ? <span className="whitespace-nowrap font-pixel text-[19px] leading-[1.2] text-kind-ink">{at}</span> : <span />}
    </div>
  );
}

export interface SwipeRowProps extends RowProps {
  /** Finish or reopen: the check box, and a swipe to the right. */
  onToggle: () => void;
  /** A swipe to the left, and a button that shows on hover or keyboard focus. */
  onSnooze?: () => void;
  /** What snoozing does, in a word or two. */
  snoozeLabel?: string;
}

/** How far a row must move before letting go does something. */
const COMMIT = 90;

/** A Row that finishes when swiped right and snoozes when swiped left. */
export function SwipeRow({ onToggle, onSnooze, snoozeLabel = "Tomorrow", ...row }: SwipeRowProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const swipedAt = useRef(0);

  // The row follows the finger without re-rendering, so it stays smooth in long lists.
  function moveTo(dx: number, animate: boolean) {
    const slide = slideRef.current;
    if (!slide) return;
    slide.style.transition = animate ? "transform 0.2s" : "none";
    slide.style.transform = dx ? `translateX(${dx}px)` : "";
    if (dx) wrapRef.current?.setAttribute("data-dir", dx > 0 ? "right" : "left");
    else setTimeout(() => !drag.current && wrapRef.current?.removeAttribute("data-dir"), 200);
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return;
    drag.current = { x: event.clientX, y: event.clientY, dx: 0, active: false };
  }

  function onPointerMove(event: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.active) {
      // Mostly up or down is a scroll: leave it to the page.
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      if (Math.abs(dx) < 10) return;
      d.active = true;
      slideRef.current?.setPointerCapture?.(event.pointerId);
    }
    d.dx = onSnooze ? dx : Math.max(0, dx);
    moveTo(d.dx, false);
  }

  function onPointerEnd(event: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    swipedAt.current = Date.now();
    moveTo(0, true);
    if (event.type !== "pointerup" || Math.abs(d.dx) < COMMIT) return;
    if (d.dx > 0) onToggle();
    else onSnooze?.();
  }

  // Letting go after a swipe also fires a click, which must not open the row.
  function onClickCapture(event: MouseEvent) {
    if (Date.now() - swipedAt.current > 300) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div ref={wrapRef} className="group/swipe relative -mx-1.5 overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-between px-[18px] font-pixel text-[21px] text-on-fill opacity-0 group-data-[dir=left]/swipe:bg-task group-data-[dir=right]/swipe:bg-habit group-data-[dir=left]/swipe:opacity-100 group-data-[dir=right]/swipe:opacity-100"
      >
        <span className="group-data-[dir=left]/swipe:invisible">{row.done ? "Reopen" : "Done"}</span>
        <span className="group-data-[dir=right]/swipe:invisible">{snoozeLabel}</span>
      </div>
      <div
        ref={slideRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
        className="relative touch-pan-y select-none bg-bg"
      >
        <RowBody {...row} onToggle={onToggle} />
        {onSnooze && (
          <button
            type="button"
            onClick={onSnooze}
            aria-label={`${snoozeLabel}: ${row.title}`}
            className="pointer-events-none absolute inset-y-1.5 right-1.5 min-w-[44px] bg-panel-high px-3 font-pixel text-pixel text-ink opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 [@media(hover:hover)]:group-hover/swipe:pointer-events-auto [@media(hover:hover)]:group-hover/swipe:opacity-100"
          >
            {snoozeLabel}
          </button>
        )}
      </div>
    </div>
  );
}
