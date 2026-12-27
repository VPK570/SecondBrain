"use client";

import { useRef, type PointerEvent, type RefObject } from "react";

/** How far to swipe before letting go changes the day. */
const COMMIT = 70;

interface Options {
  /** The part that follows the finger. */
  slideRef: RefObject<HTMLElement | null>;
  /** True while something is being dragged, which looks like a swipe but isn't. */
  isBusy: () => boolean;
  /** 1 for the next day, -1 for the day before. */
  onSwipe: (step: 1 | -1) => void;
}

/** Swiping sideways over the grid. Up and down stay with the page: give the element `touch-pan-y`. */
export function useDaySwipe({ slideRef, isBusy, onSwipe }: Options) {
  const swipe = useRef<{ id: number; x: number; y: number; dx: number; on: boolean } | null>(null);

  function moveTo(dx: number, smooth: boolean) {
    const slide = slideRef.current;
    if (!slide) return;
    slide.style.transition = smooth ? "transform 0.15s" : "none";
    slide.style.transform = dx ? `translateX(${dx}px)` : "";
  }

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, on: false };
  }

  function onPointerMove(event: PointerEvent) {
    const s = swipe.current;
    if (!s || s.id !== event.pointerId) return;
    if (isBusy()) {
      swipe.current = null;
      return;
    }
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) swipe.current = null;
      if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      s.on = true;
    }
    s.dx = dx;
    moveTo(dx, false);
  }

  function onPointerEnd(event: PointerEvent) {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.on) return;
    const go = event.type === "pointerup" && Math.abs(s.dx) > COMMIT;
    // The new day appears in place. Going back slides.
    moveTo(0, !go);
    if (go) onSwipe(s.dx < 0 ? 1 : -1);
  }

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
}
