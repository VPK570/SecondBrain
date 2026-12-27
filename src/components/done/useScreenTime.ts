"use client";

import { useEffect, useState } from "react";
import type { Range } from "@/lib/done";
import { getPhoneStatus, getUsage, isNative } from "@/lib/native";
import { parseLocalDate } from "@/lib/parseLocalDate";

/** Looking at your plans isn't what this is about. */
const OWN_APP = "app.secondbrain.mobile";

export interface ScreenTime {
  /** The user let the app see it, in Android's settings. */
  allowed: boolean;
  minutes: number;
  /** The most used apps: "Instagram and YouTube". */
  top: string;
}

/**
 * Time spent in other apps since the day `from`. Null on the website, until it
 * is known, and for a month, because Android only remembers about a week.
 */
export function useScreenTime(range: Range, from: string): ScreenTime | null {
  const [time, setTime] = useState<ScreenTime | null>(null);

  useEffect(() => {
    setTime(null);
    if (!isNative() || range === "month") return;
    let current = true;
    async function read() {
      const status = await getPhoneStatus();
      if (!status) return;
      const apps = status.usageAccess ? await getUsage(parseLocalDate(from).getTime(), Date.now()) : [];
      if (!current) return;
      const others = apps.filter((app) => app.pkg !== OWN_APP);
      setTime({
        allowed: status.usageAccess,
        minutes: others.reduce((sum, app) => sum + app.minutes, 0),
        top: others.slice(0, 2).map((app) => app.label).join(" and "),
      });
    }
    void read();
    // Coming back from Android's settings.
    const onVisible = () => void (document.hidden || read());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [range, from]);

  return time;
}
