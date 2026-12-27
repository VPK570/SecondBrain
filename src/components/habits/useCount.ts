"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const WAIT_MS = 600;

/**
 * A count that goes up and down with quick taps. The screen follows every tap,
 * and the last number is saved when the tapping stops.
 */
export function useCount(saved: number, save: (count: number) => Promise<unknown>) {
  const [tapped, setTapped] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ save, tapped });
  latest.current = { save, tapped };

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const count = latest.current.tapped;
    if (count === null) return;
    await latest.current.save(count);
    // Unless there were more taps while it was saving.
    setTapped((now) => (now === count ? null : now));
  }, []);

  const set = useCallback(
    (count: number) => {
      latest.current.tapped = count;
      setTapped(count);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), WAIT_MS);
    },
    [flush]
  );

  useEffect(
    () => () => {
      if (timer.current) void flush();
    },
    [flush]
  );

  return { count: tapped ?? saved, set };
}
