"use client";

import { useEffect, useState } from "react";
import { idbStorage, queueAvailable, subscribeQueue } from "./storage";

/** Number of captures waiting in the offline queue on this device. */
export function usePendingCaptures() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!queueAvailable()) return;
    let alive = true;
    const refresh = () =>
      idbStorage
        .all()
        .then((items) => alive && setCount(items.length))
        .catch(() => undefined);
    refresh();
    const unsubscribe = subscribeQueue(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return count;
}
