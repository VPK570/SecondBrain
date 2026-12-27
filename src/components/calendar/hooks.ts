"use client";

import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 1024px)";

function onWideChange(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** Room for a whole week and a side panel. The same width as Tailwind's `lg:`. */
export function useIsWide(): boolean {
  return useSyncExternalStore(
    onWideChange,
    () => window.matchMedia(WIDE).matches,
    () => false
  );
}
