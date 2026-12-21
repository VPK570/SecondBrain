"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { flushQueue } from "@/lib/offline/queue";
import { idbStorage, queueAvailable } from "@/lib/offline/storage";
import { sendCapture } from "@/lib/offline/send";

const RETRY_EVERY_MS = 30_000;

/** Sends offline captures when the app opens, comes back online or becomes visible. */
export function OfflineSync() {
  const running = useRef(false);

  useEffect(() => {
    if (!queueAvailable()) return;
    const supabase = createClient();

    async function flush() {
      if (running.current || navigator.onLine === false) return;
      running.current = true;
      try {
        const userId = (await supabase.auth.getSession()).data.session?.user.id;
        if (!userId) return;
        const pending = (await idbStorage.all()).filter((i) => i.userId === userId);
        if (!pending.length) return;
        const run = () => flushQueue(idbStorage, userId, sendCapture);
        // One tab at a time; client_id makes a double send harmless anyway.
        // With ifAvailable the callback gets null when another tab holds the lock.
        const result = navigator.locks
          ? await navigator.locks.request("sb-capture-flush", { ifAvailable: true }, (lock) => (lock ? run() : null))
          : await run();
        if (result?.sent) {
          toast.success(`Synced ${result.sent} offline capture${result.sent === 1 ? "" : "s"}`);
        }
      } catch {
        // Try again on the next trigger.
      } finally {
        running.current = false;
      }
    }

    const onVisible = () => document.visibilityState === "visible" && flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(flush, RETRY_EVERY_MS);
    flush();
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, []);

  return null;
}
