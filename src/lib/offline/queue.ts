// Offline capture queue: voice clips made without a connection wait in
// IndexedDB and are sent oldest-first when the app is back online. Tasks and
// inbox items wait with all other changes (outbox.ts). The ones an older
// version put in this queue are still sent.
import type { AiParseResponse } from "@/lib/ai/client";

interface QueuedBase {
  clientId: string;
  userId: string;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  lastError?: string;
}

export interface QueuedTaskFields {
  title: string;
  due_date: string | null;
  priority?: "low" | "medium" | "high";
  project_id: string | null;
  recurrence_rule?: string | null;
  estimated_minutes?: number | null;
  /** Blocks for the editor, as in tasks.content. */
  content?: string | null;
  is_unsure?: boolean;
}

export type QueuedCapture =
  | (QueuedBase & { kind: "task"; fields: QueuedTaskFields })
  | (QueuedBase & { kind: "inbox"; body: string; suggestedType: string; source: string })
  | (QueuedBase & { kind: "voice"; audio: Blob; mimeType: string; parsed?: AiParseResponse });

export type NewCapture =
  | { kind: "task"; userId: string; fields: QueuedTaskFields }
  | { kind: "inbox"; userId: string; body: string; suggestedType: string; source: string }
  | { kind: "voice"; userId: string; audio: Blob; mimeType: string };

/** "ok": done, remove. "network": offline, stop and retry later. "error": retry this one later. */
export type SendOutcome = "ok" | "network" | "error";

export interface QueueStorage {
  all(): Promise<QueuedCapture[]>;
  put(item: QueuedCapture): Promise<void>;
  remove(clientId: string): Promise<void>;
}

export function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // RFC 4122 v4 from Math.random as a last resort (old Safari).
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function toQueued(capture: NewCapture, now = Date.now(), clientId = newClientId()): QueuedCapture {
  return { ...capture, clientId, createdAt: now, attempts: 0, nextAttemptAt: now } as QueuedCapture;
}

/** 5s, 10s, 20s … capped at 10 minutes. */
export function backoffMs(attempts: number) {
  return Math.min(5_000 * 2 ** Math.max(0, attempts - 1), 10 * 60_000);
}

const NETWORK_ERROR = /failed to fetch|networkerror|network request failed|load failed|fetch failed|offline|can't be reached/i;

export function isNetworkError(message: string | undefined | null) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return !!message && NETWORK_ERROR.test(message);
}

export interface FlushResult {
  sent: number;
  remaining: number;
  offline: boolean;
}

/**
 * Sends due items for `userId`, oldest first. Stops at the first network
 * failure (still offline); other failures back off and the loop continues.
 */
export async function flushQueue(
  storage: QueueStorage,
  userId: string,
  send: (item: QueuedCapture) => Promise<SendOutcome>,
  now = Date.now()
): Promise<FlushResult> {
  const items = (await storage.all()).sort((a, b) => a.createdAt - b.createdAt);
  let sent = 0;
  let offline = false;
  for (const item of items) {
    if (item.userId !== userId || item.nextAttemptAt > now) continue;
    let outcome: SendOutcome;
    try {
      outcome = await send(item);
    } catch (e) {
      outcome = isNetworkError((e as Error)?.message) ? "network" : "error";
    }
    if (outcome === "ok") {
      await storage.remove(item.clientId);
      sent++;
      continue;
    }
    const attempts = item.attempts + 1;
    await storage.put({ ...item, attempts, nextAttemptAt: now + backoffMs(attempts) });
    if (outcome === "network") {
      offline = true;
      break;
    }
  }
  const remaining = (await storage.all()).filter((i) => i.userId === userId).length;
  return { sent, remaining, offline };
}

export function memoryStorage(initial: QueuedCapture[] = []): QueueStorage {
  const map: Record<string, QueuedCapture> = {};
  for (const i of initial) map[i.clientId] = i;
  return {
    all: async () => Object.keys(map).map((k) => map[k]),
    put: async (item) => {
      map[item.clientId] = item;
    },
    remove: async (id) => {
      delete map[id];
    },
  };
}
