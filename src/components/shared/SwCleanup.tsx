"use client";

import { useEffect } from "react";

/**
 * Caches of earlier versions, which kept answers of /api and Supabase. Signing
 * out didn't remove them, and offline they passed old data off as new.
 */
const OLD_CACHES = [
  "api-cache",
  "apis",
  "cross-origin",
  "google-fonts-stylesheets",
  "google-fonts-webfonts",
  "next-data",
  "next-image",
  "next-static-js-assets",
  "pages-rsc-prefetch",
  "start-url",
  "static-audio-assets",
  "static-data-assets",
  "static-font-assets",
  "static-image-assets",
  "static-js-assets",
  "static-style-assets",
  "static-video-assets",
];

const drop = (names: string[]) => Promise.all(names.map((name) => caches.delete(name).catch(() => false)));

/** Nothing writes these caches any more, so delete what is left of them. */
export function SwCleanup() {
  useEffect(() => {
    if (typeof caches !== "undefined") void drop(OLD_CACHES);
  }, []);
  return null;
}

/** Dropped on sign-out. The pages hold no data, but the next user gets their own copies. */
export async function clearUserCaches() {
  if (typeof caches === "undefined") return;
  await drop(["pages", "pages-next", "pages-rsc"].concat(OLD_CACHES));
}
