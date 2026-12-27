"use client";

import { useEffect } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { mutate } from "swr";
import { createClient } from "@/lib/supabase/client";

/** Keep an unused channel this long, so changing screens doesn't reconnect every table. */
const LINGER_MS = 5000;

interface TableChannel {
  channel: RealtimeChannel;
  /** SWR key → how many components want it refreshed. */
  keys: Record<string, number>;
  closing: ReturnType<typeof setTimeout> | null;
}

const channels: Record<string, TableChannel> = {};
let opened = 0;

function open(id: string, userId: string, table: string): TableChannel {
  const entry = { keys: {}, closing: null } as unknown as TableChannel;
  // A fresh name each time: Supabase hands back the old channel for a name it
  // is still closing, and a channel can't be listened to twice.
  entry.channel = createClient()
    .channel(`rt:${id}:${++opened}`)
    .on("postgres_changes", { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` }, () => {
      Object.keys(entry.keys).forEach((key) => void mutate(key));
    })
    .subscribe();
  return entry;
}

/** Refresh `keys` whenever a row of `table` changes. Returns the function that stops it. */
export function watchTable(userId: string, table: string, keys: string[]): () => void {
  const id = `${table}:${userId}`;
  const entry = channels[id] ?? (channels[id] = open(id, userId, table));
  if (entry.closing) clearTimeout(entry.closing);
  entry.closing = null;
  keys.forEach((key) => (entry.keys[key] = (entry.keys[key] ?? 0) + 1));

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    keys.forEach((key) => {
      if (--entry.keys[key] <= 0) delete entry.keys[key];
    });
    if (Object.keys(entry.keys).length > 0) return;
    entry.closing = setTimeout(() => {
      delete channels[id];
      void createClient().removeChannel(entry.channel);
    }, LINGER_MS);
  };
}

/**
 * Live updates for one table. Each table has its own channel, so a table that
 * doesn't exist or isn't published can't stop the others.
 */
export function useTableRealtime(userId: string | null | undefined, table: string, keys: string[]) {
  const joined = keys.join("|");
  useEffect(() => {
    if (!userId || !joined) return;
    return watchTable(userId, table, joined.split("|"));
  }, [userId, table, joined]);
}
