"use client";

import { useSyncExternalStore } from "react";
import { usePendingCaptures } from "@/lib/offline/usePendingCaptures";

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** Says that there is no connection, and how much waits for one. Nothing when all is well. */
export function SyncNote() {
  const isOnline = useSyncExternalStore(
    subscribe,
    () => navigator.onLine !== false,
    () => true
  );
  const waiting = usePendingCaptures();
  const changes = `${waiting} ${waiting === 1 ? "change" : "changes"}`;
  const text = isOnline
    ? waiting > 0 && `Sending ${changes}`
    : waiting > 0
      ? `Offline. ${changes} will be sent later.`
      : "Offline. You can keep going.";
  return (
    <div role="status" className="shrink-0">
      {text && <p className="border-t-3 border-line px-4 py-3 font-pixel text-pixel-sm">{text}</p>}
    </div>
  );
}
