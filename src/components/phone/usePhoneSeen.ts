"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePhoneStatus } from "./usePhoneStatus";

const AGAIN_AFTER_MS = 24 * 60 * 60_000;

/** What was said last, so it isn't said again at every start. */
const said: Record<string, { rings: boolean; at: number }> = {};

/**
 * Tells the server once a day whether this phone rings for tasks. While it does,
 * task events in Google Calendar get no reminder of their own.
 */
export function usePhoneSeen(userId: string) {
  const rings = usePhoneStatus()?.notifications;

  useEffect(() => {
    if (rings === undefined) return;
    const last = said[userId];
    if (last?.rings === rings && Date.now() - last.at < AGAIN_AFTER_MS) return;
    said[userId] = { rings, at: Date.now() };
    createClient()
      .from("user_settings")
      .upsert({ user_id: userId, phone_seen_at: rings ? new Date().toISOString() : null }, { onConflict: "user_id" })
      .select("user_id")
      .then(({ data, error }) => {
        // Nobody asked for this, so nobody has to hear about it. It is tried again the next time.
        if (error || !data?.length) delete said[userId];
      });
  }, [userId, rings]);
}
