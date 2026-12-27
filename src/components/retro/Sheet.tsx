"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { IconButton } from "./Button";
import { registerSheet } from "./sheetHistory";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

const SLIDE_MS = 220;

export interface SheetProps {
  open: boolean;
  /** Called by the close button, the dark area, Escape, Back and dragging down. */
  onClose: () => void;
  /** Shown at the top, and the name screen readers use. */
  title: string;
  /** Nearly the whole height, for search and the smart box. */
  full?: boolean;
  /** What gets focus when it opens. Without it, the sheet itself. */
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/** A panel that slides up from the bottom. Keep it mounted and change `open`, so it can also slide away. */
export function Sheet({ open, onClose, title, full, initialFocus, children }: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; at: number; dy: number; active: boolean } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // While it slides away it keeps showing what it had, even if the caller has cleared it.
  const [shown, setShown] = useState(open);
  const last = useRef({ title, children });
  if (open) last.current = { title, children };

  useEffect(() => {
    if (open) {
      setShown(true);
      return;
    }
    if (panelRef.current) panelRef.current.style.transform = "";
    const timer = setTimeout(() => setShown(false), SLIDE_MS + 20);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const before = document.activeElement as HTMLElement | null;
    if (!panel?.contains(before)) (initialFocus?.current ?? panel)?.focus({ preventScroll: true });

    const sheet = registerSheet(() => onCloseRef.current());

    function onKeyDown(event: KeyboardEvent) {
      if (!sheet.isTop() || event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key !== "Tab" || !panel) return;
      const all = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!all.length) return event.preventDefault();
      const active = document.activeElement;
      const edge = event.shiftKey ? all[0] : all[all.length - 1];
      if (active === edge || active === panel || !panel.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? all[all.length - 1] : all[0]).focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      sheet.release();
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [open, initialFocus]);

  // Dragging works from the title row, so the content below can scroll.
  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return;
    drag.current = { y: event.clientY, at: Date.now(), dy: 0, active: false };
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const d = drag.current;
    const panel = panelRef.current;
    if (!d || !panel) return;
    d.dy = Math.max(0, event.clientY - d.y);
    if (!d.active) {
      if (d.dy < 8) return;
      d.active = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      panel.style.transition = "none";
    }
    panel.style.transform = `translateY(${d.dy}px)`;
  }

  function onPointerEnd(event: PointerEvent) {
    const d = drag.current;
    const panel = panelRef.current;
    drag.current = null;
    if (!d?.active || !panel) return;
    panel.style.transition = "";
    const flick = d.dy > 30 && d.dy / (Date.now() - d.at) > 0.6;
    if (event.type === "pointerup" && (d.dy > 110 || flick)) onCloseRef.current();
    else panel.style.transform = "";
  }

  if (typeof document === "undefined" || !(open || shown)) return null;

  return createPortal(
    <div
      className={clsx("fixed inset-0 z-50", !open && "pointer-events-none")}
      // Already closed for everyone but the eye.
      aria-hidden={open ? undefined : true}
    >
      <div
        className={clsx(
          "absolute inset-0 touch-none bg-black/65 transition-opacity duration-150",
          open ? "animate-fade-in" : "opacity-0"
        )}
        onClick={() => onCloseRef.current()}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-labelledby={titleId}
        tabIndex={-1}
        className={clsx(
          "absolute inset-x-0 bottom-0 mx-auto flex max-h-[94%] flex-col border-t-4 border-task bg-bg text-ink outline-none [transition:transform_0.22s_steps(8)] md:max-w-[560px] md:border-x-3 md:border-x-line",
          full && "h-[94%]",
          open ? "animate-[sheet-up_0.22s_steps(8)]" : "translate-y-[105%]"
        )}
      >
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className="flex shrink-0 touch-none select-none items-center justify-between gap-3 pb-1.5 pl-5 pr-3 pt-3"
        >
          <h2 id={titleId} className="min-w-0 break-words font-title text-sheet">
            {last.current.title}
          </h2>
          <IconButton icon="x" label="Close" onClick={() => onCloseRef.current()} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pb-[calc(22px+env(safe-area-inset-bottom,0px))]">
          {last.current.children}
        </div>
      </div>
    </div>,
    document.body
  );
}
