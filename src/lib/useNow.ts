"use client";

import { useEffect, useState } from "react";

/**
 * The current time, refreshed on every full minute, or every `everyMs`. It
 * rests while the page is hidden and catches up when it is shown again. The
 * component using it renders again each time, so keep fast ones small.
 */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      timer = setTimeout(tick, everyMs - (Date.now() % everyMs));
    };
    const tick = () => {
      setNow(new Date());
      wait();
    };
    const onVisibility = () => {
      clearTimeout(timer);
      if (!document.hidden) tick();
    };
    if (!document.hidden) wait();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [everyMs]);

  return now;
}
