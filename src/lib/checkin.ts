"use client";

import { useCallback, useState } from "react";
import { dayKey } from "@/lib/dates";
import { readSavedRows, writeSavedRows } from "@/lib/savedRows";

export type Checkin = "morning" | "evening";

interface Seen {
  kind: Checkin;
  day: string;
}

/** Which check-in to offer at this hour, unless it was already done or closed today. */
export function checkinDue(now: Date, seen: Seen[]): Checkin | null {
  const hour = now.getHours();
  const kind = hour >= 5 && hour < 12 ? "morning" : hour >= 19 ? "evening" : null;
  if (!kind) return null;
  const today = dayKey(now);
  return seen.some((entry) => entry.kind === kind && entry.day === today) ? null : kind;
}

// Kept with the saved lists, because signing out clears those. When storage is
// blocked they are remembered until the app is closed.
const keyOf = (userId: string) => `checkins:${userId}`;
const memory: Record<string, Seen[]> = {};

export function readCheckins(userId: string): Seen[] {
  return readSavedRows<Seen>(keyOf(userId)) ?? memory[userId] ?? [];
}

export function saveCheckin(userId: string, kind: Checkin, day: string): Seen[] {
  const seen = readCheckins(userId)
    .filter((entry) => entry.kind !== kind)
    .concat({ kind, day });
  memory[userId] = seen;
  writeSavedRows(keyOf(userId), seen);
  return seen;
}

/** The check-in to offer now, and a function that puts it away for today on this device. */
export function useCheckin(userId: string, now: Date): [Checkin | null, (kind: Checkin) => void] {
  const [seen, setSeen] = useState(() => readCheckins(userId));
  const close = useCallback((kind: Checkin) => setSeen(saveCheckin(userId, kind, dayKey(new Date()))), [userId]);
  return [checkinDue(now, seen), close];
}
