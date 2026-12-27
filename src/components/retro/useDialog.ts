"use client";

import { useEffect, useRef, type RefObject } from "react";
import { registerSheet } from "./sheetHistory";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * What everything that covers the page needs while it is open: focus moves in,
 * Tab stays inside, Escape and the Back button close it, and focus goes back
 * afterwards.
 */
export function useDialog(
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
  initialFocus?: RefObject<HTMLElement | null>
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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
  }, [open, panelRef, initialFocus]);
}
