"use client";

import { useSyncExternalStore } from "react";
import { getTheme, setTheme, THEME_EVENT, type Theme } from "./theme";

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** `const [theme, setTheme] = useTheme()`, for the Dark / Light / Auto choice. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  return [useSyncExternalStore(subscribe, getTheme, () => "auto" as Theme), setTheme];
}
