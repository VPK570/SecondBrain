"use client";

import { useCallback } from "react";
import { runMutation } from "@/lib/mutate";
import { useRows } from "@/lib/rows";
import { createClient } from "@/lib/supabase/client";

/** Kept in the account, so they are the same on every device. */
export interface UserSettings {
  google_calendar_connected: boolean;
  calendar_ids: string[];
  brief_push: boolean;
  brief_time: string;
  habit_nudge_time: string | null;
  reminder_lead_minutes: number;
  /** Null when calendar events should not ring. */
  event_lead_minutes: number | null;
  quiet_start: string | null;
  quiet_end: string | null;
}

/** The same as in the database. Someone who never changed anything has no row. */
const DEFAULTS: UserSettings = {
  google_calendar_connected: false,
  calendar_ids: ["primary"],
  brief_push: true,
  brief_time: "08:00",
  habit_nudge_time: "20:00",
  reminder_lead_minutes: 10,
  event_lead_minutes: 10,
  quiet_start: null,
  quiet_end: null,
};
const COLUMNS = Object.keys(DEFAULTS).join(", ");

export function useUserSettings(userId: string) {
  const key = `user_settings:${userId}`;
  const state = useRows<UserSettings>(key, () =>
    createClient().from("user_settings").select(COLUMNS).eq("user_id", userId).returns<UserSettings[]>()
  );
  const save = useCallback(
    async (patch: Partial<UserSettings>) => {
      const res = await runMutation<UserSettings[]>({
        key,
        optimistic: (rows) => [{ ...DEFAULTS, ...rows?.[0], ...patch }],
        request: () =>
          createClient().from("user_settings").upsert({ user_id: userId, ...patch }, { onConflict: "user_id" }).select("user_id"),
        errorMsg: "Couldn't save the setting",
      });
      return res.ok;
    },
    [key, userId]
  );
  const settings: UserSettings = { ...DEFAULTS, ...state.rows[0] };
  return { ...state, settings, save };
}
