"use client";

import { useEffect, useMemo, useState } from "react";
import { useUser } from "@/lib/session";
import { squash } from "./changes";
import { useWaitingChanges } from "./outbox";
import { idbStorage, queueAvailable, subscribeQueue } from "./storage";

/** How many things of this user wait on the device to be sent: voice clips, and rows that were added or changed. */
export function usePendingCaptures() {
  const { id: userId } = useUser();
  const [clips, setClips] = useState(0);
  const waiting = useWaitingChanges();
  const changes = useMemo(
    () => squash(waiting.filter((change) => change.userId === userId)).filter((change) => !change.cameToNothing).length,
    [waiting, userId]
  );

  useEffect(() => {
    if (!queueAvailable()) return;
    let alive = true;
    const refresh = () =>
      idbStorage
        .all()
        .then((items) => alive && setClips(items.filter((item) => item.userId === userId).length))
        .catch(() => undefined);
    refresh();
    const unsubscribe = subscribeQueue(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [userId]);
  return clips + changes;
}
