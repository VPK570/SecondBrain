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

/** Caches that can hold one user's pages; dropped on sign-out. */
export async function clearUserCaches() {
  if (typeof caches === "undefined") return;
  await Promise.all(["pages", "start-url", "api-cache"].map((name) => caches.delete(name).catch(() => false)));
}
