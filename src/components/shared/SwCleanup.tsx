"use client";

import { useEffect } from "react";

// Older service workers cached /api/* responses (per-user data) in "api-cache".
// That cache is no longer written; delete it so stale data doesn't linger.
export function SwCleanup() {
  useEffect(() => {
    if (typeof caches === "undefined") return;
    caches.delete("api-cache").catch(() => {});
  }, []);
  return null;
}
