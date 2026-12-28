"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { flushQueue } from "@/lib/offline/queue";
import { subscribeAnswers, subscribeChanges, waitingChanges } from "@/lib/offline/outbox";
import { idbStorage, queueAvailable } from "@/lib/offline/storage";
import { sendCapture } from "@/lib/offline/send";
import { sendChanges } from "@/lib/offline/sendChanges";
import { useUser } from "@/lib/session";

const RETRY_EVERY_MS = 30_000;

/** Sends what waits on this device when the app opens, comes back online or becomes visible. */
export function OfflineSync() {
  const { id: userId } = useUser();
  const running = useRef(false);

  // A note typed just before the app was closed. After this it tries again by itself.
  useEffect(() => {
    import("@/lib/noteDrafts").then(({ resumeNotes }) => resumeNotes(userId)).catch(() => undefined);
  }, [userId]);

  useEffect(() => {
    if (!queueAvailable()) return;
    const supabase = createClient();

    async function flush() {
      if (running.current || navigator.onLine === false) return;
      running.current = true;
      try {
        const { session } = (await supabase.auth.getSession()).data;
        if (session?.user.id !== userId) return;
        const captures = (await idbStorage.all()).some((i) => i.userId === userId);
        if (!captures && !waitingChanges().some((change) => change.userId === userId)) return;
        const run = async () => {
          const changes = await sendChanges(userId);
          return changes + (await flushQueue(idbStorage, userId, sendCapture)).sent;
        };
        // One tab at a time; the ids make a double send harmless anyway.
        // With ifAvailable the callback gets null when another tab holds the lock.
        const sent = navigator.locks
          ? await navigator.locks.request("sb-capture-flush", { ifAvailable: true }, (lock) => (lock ? run() : null))
          : await run();
        if (sent) toast.success(sent === 1 ? "Back online, 1 thing saved" : `Back online, ${sent} things saved`);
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
    // Something had to wait although there is a connection, for example behind an earlier change.
    const stopChanges = subscribeChanges(() => void (waitingChanges().length && flush()));
    const stopAnswers = subscribeAnswers(flush);
    flush();
    return () => {
      stopChanges();
      stopAnswers();
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [userId]);

  return null;
}
