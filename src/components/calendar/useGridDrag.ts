"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from "react";
import type { Kind } from "@/components/retro";
import { edgeScroll, momentAt, snap, type HourRow } from "@/lib/calendarLayout";
import { buzz } from "@/lib/native";

/** Height of one hour. */
export const HOUR_PX = 64;

/** How long a finger rests on something before it can be dragged. Shorter would get in the way of scrolling. */
const HOLD_MS = 320;
const SLOP_TOUCH = 10;
const SLOP_MOUSE = 6;

export interface DragItem {
  /** The key of a GridItem, or of a task in the tray. */
  key: string;
  title: string;
  kind: Kind;
  minutes: number;
  /** Milliseconds between its start and the place it was picked up. */
  grab: number;
  /** It began on an earlier day, so its start may stay off this one. */
  startsBefore?: boolean;
}

export interface Drop {
  column: number;
  start: number;
}

interface Session {
  item: DragItem;
  pointer: number;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  mouse: boolean;
  started: boolean;
  /** It has been away from the edges. Until then it doesn't scroll: a drag from the tray begins at one. */
  inside: boolean;
  timer?: ReturnType<typeof setTimeout>;
  frame?: number;
  drop: Drop | null;
}

interface Options {
  /** Around everything that can be dragged. */
  rootRef: RefObject<HTMLElement | null>;
  /** The columns, without the hour labels. */
  gridRef: RefObject<HTMLElement | null>;
  /** What covers the grid at the top and, on a phone, at the bottom. */
  headerRef: RefObject<HTMLElement | null>;
  trayRef: RefObject<HTMLElement | null>;
  rows: HourRow[];
  columns: number;
  onDrop: (item: DragItem, drop: Drop) => void;
}

/**
 * Dragging things onto the hour grid. A mouse drags at once. A finger has to
 * rest first, so swiping over the same things still scrolls the page.
 */
export function useGridDrag(options: Options) {
  const [active, setActive] = useState<{ item: DragItem; drop: Drop | null } | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const session = useRef<Session | null>(null);
  const stop = useRef<(save: boolean) => void>(() => {});
  const endedAt = useRef(0);
  const latest = useRef(options);
  latest.current = options;
  const { rootRef } = options;

  const moveGhost = useCallback(() => {
    const s = session.current;
    // Above the finger, which would hide it.
    if (s && ghostRef.current) ghostRef.current.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -150%)`;
  }, []);

  const findDrop = useCallback((s: Session): Drop | null => {
    const { gridRef, headerRef, trayRef, rows, columns } = latest.current;
    const grid = gridRef.current?.getBoundingClientRect();
    if (!grid) return null;
    const { top, bottom } = visibleArea(headerRef.current, trayRef.current, gridRef.current!);
    // On a phone the thumb may rest on the hour labels.
    const left = columns > 1 ? grid.left : 0;
    if (s.y < top || s.y > bottom || s.x < left || s.x > grid.right + 16) return null;
    const column = Math.min(columns - 1, Math.max(0, Math.floor(((s.x - grid.left) / grid.width) * columns)));
    const under = momentAt(rows, column, (s.y - grid.top) / HOUR_PX);
    const earliest = momentAt(rows, column, 0);
    const start = snap(under - s.item.grab);
    return { column, start: s.item.startsBefore ? start : Math.max(start, earliest) };
  }, []);

  const pick = useCallback(
    (event: PointerEvent, item: DragItem) => {
      if (event.button !== 0 || !event.isPrimary || session.current) return;
      const s: Session = {
        item,
        pointer: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        fromX: event.clientX,
        fromY: event.clientY,
        mouse: event.pointerType === "mouse",
        started: false,
        inside: false,
        drop: null,
      };
      session.current = s;

      const step = () => {
        const { headerRef, trayRef, gridRef } = latest.current;
        const scroller = gridRef.current?.closest("main");
        if (scroller && gridRef.current) {
          const { top, bottom } = visibleArea(headerRef.current, trayRef.current, gridRef.current);
          const speed = edgeScroll(s.y, top, bottom);
          if (!speed) s.inside = true;
          // Below the edge is the tray, where letting go puts it back.
          if (speed && s.inside && s.y < bottom) scroller.scrollTop += speed;
        }
        const drop = findDrop(s);
        if (drop?.column !== s.drop?.column || drop?.start !== s.drop?.start) {
          s.drop = drop;
          setActive({ item, drop });
        }
        s.frame = requestAnimationFrame(step);
      };
      const begin = () => {
        s.started = true;
        if (!s.mouse) buzz();
        setActive({ item, drop: null });
        requestAnimationFrame(moveGhost);
        step();
      };
      const onMove = (e: globalThis.PointerEvent) => {
        if (e.pointerId !== s.pointer) return;
        s.x = e.clientX;
        s.y = e.clientY;
        if (s.started) return moveGhost();
        const far = Math.hypot(s.x - s.fromX, s.y - s.fromY);
        if (s.mouse && far > SLOP_MOUSE) begin();
        // A finger that moves this early is scrolling.
        else if (!s.mouse && far > SLOP_TOUCH) finish(false);
      };
      const onEnd = (e: globalThis.PointerEvent) => {
        if (e.pointerId === s.pointer) finish(e.type === "pointerup");
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") finish(false);
      };
      const finish = (save: boolean) => {
        clearTimeout(s.timer);
        if (s.frame) cancelAnimationFrame(s.frame);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        window.removeEventListener("keydown", onKey);
        session.current = null;
        if (!s.started) return;
        endedAt.current = Date.now();
        const drop = save ? findDrop(s) : null;
        setActive(null);
        if (drop) latest.current.onDrop(item, drop);
      };

      stop.current = finish;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      window.addEventListener("keydown", onKey);
      if (!s.mouse) s.timer = setTimeout(begin, HOLD_MS);
    },
    [findDrop, moveGhost]
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Keeps the page still under a drag. React's own touchmove can't do that, because it is passive.
    const holdStill = (event: TouchEvent) => {
      if (session.current?.started && event.cancelable) event.preventDefault();
    };
    root.addEventListener("touchmove", holdStill, { passive: false });
    return () => {
      root.removeEventListener("touchmove", holdStill);
      if (session.current) stop.current(false);
    };
  }, [rootRef]);

  const isDragging = useCallback(() => Boolean(session.current?.started), []);

  /** For the element of `rootRef`. */
  const rootProps = {
    // Letting go also fires a click, which must not open what was dropped.
    onClickCapture: (event: MouseEvent) => {
      if (Date.now() - endedAt.current > 300) return;
      event.preventDefault();
      event.stopPropagation();
    },
    // Android's menu for a long press.
    onContextMenu: (event: MouseEvent) => {
      if (session.current && !session.current.mouse) event.preventDefault();
    },
  };

  return { active, ghostRef, pick, isDragging, rootProps };
}

/** The part of the screen where the grid can be seen. */
function visibleArea(header: HTMLElement | null, tray: HTMLElement | null, grid: HTMLElement) {
  const screen = grid.closest("main")?.getBoundingClientRect();
  return {
    top: header?.getBoundingClientRect().bottom ?? screen?.top ?? 0,
    bottom: tray?.getBoundingClientRect().top ?? screen?.bottom ?? window.innerHeight,
  };
}
