"use client";

import { lazy, Suspense } from "react";
import { useNative } from "@/components/phone/useNative";

// Fetched only inside the app, so the website never downloads it.
const InApp = lazy(() => import("@/components/phone/InApp").then((m) => ({ default: m.InApp })));

/**
 * Keeps the phone's reminders, Now line and widgets in step with the data, saves
 * the buttons pressed in notifications, and opens what a widget or a notification
 * asked for. Shows nothing, and does nothing on the website.
 */
export function PhoneSync() {
  if (!useNative()) return null;
  return (
    <Suspense fallback={null}>
      <InApp />
    </Suspense>
  );
}
