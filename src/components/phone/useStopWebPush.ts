"use client";

import { useEffect, useRef } from "react";
import { runMutation } from "@/lib/mutate";
import { maybeSamePhone } from "@/lib/native/samePhone";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { usePhoneStatus } from "./usePhoneStatus";

const KEY = "sb-web-push-off:v1:";

function checked(userId: string): boolean {
  try {
    return window.localStorage.getItem(KEY + userId) === "1";
  } catch {
    return true;
  }
}

/** Ends the website's notifications for browsers on this phone. False if that has to be tried again. */
async function stopWebPush(userId: string): Promise<boolean> {
  const supabase = createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("id, user_agent").eq("user_id", userId);
  if (error || !data) return false;
  const ids = data.filter((sub) => maybeSamePhone(sub.user_agent, navigator.userAgent)).map((sub) => sub.id as string);
  if (!ids.length) return true;
  const res = await runMutation({
    request: () => supabase.from("push_subscriptions").delete().in("id", ids).select("id"),
    toastOnError: false,
  });
  if (res.ok) toast.info("Reminders now come from the app, so the website's notifications are off on this phone.");
  return res.ok;
}

/**
 * Once the app may ring, the website must not ring for the same things on this
 * phone. Done once: whoever turns them on again after this wants both.
 */
export function useStopWebPush(userId: string) {
  const canRing = usePhoneStatus()?.notifications === true;
  const trying = useRef(false);

  useEffect(() => {
    if (!canRing || trying.current || checked(userId)) return;
    trying.current = true;
    stopWebPush(userId)
      .catch(() => false)
      .then((ok) => {
        // Without a connection it is tried again the next time the app starts.
        if (ok) window.localStorage.setItem(KEY + userId, "1");
      });
  }, [userId, canRing]);
}
