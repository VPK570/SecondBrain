"use client";

import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 1024px)";

function onWideChange(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** The same question outside React, for something that happens on a click. */
export const isWide = () => window.matchMedia(WIDE).matches;

/** Room for the laptop's own screens: a whole week, the home page. The same width as Tailwind's `lg:`. */
export function useIsWide(): boolean {
  return useSyncExternalStore(onWideChange, isWide, () => false);
}
