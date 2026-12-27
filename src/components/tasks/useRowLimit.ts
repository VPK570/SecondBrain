"use client";

import { useCallback, useState } from "react";

const STEP = 50;

/**
 * Draws a long list in portions. Put `endRef` on an empty element after the
 * rows: when it comes near the screen, the next portion is added.
 */
export function useRowLimit() {
  const [limit, setLimit] = useState(STEP);

  const endRef = useCallback((end: HTMLElement | null) => {
    if (!end) return;
    if (typeof IntersectionObserver === "undefined") return setLimit(Infinity);
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && setLimit((n) => n + STEP),
      // The margin only works on the element that scrolls.
      { root: end.closest("main"), rootMargin: "800px 0px" }
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, []);

  const reset = useCallback(() => setLimit(STEP), []);
  return { limit, endRef, reset };
}
