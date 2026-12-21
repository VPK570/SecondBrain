"use client";

import { mutate } from "swr";
import { createClient } from "@/lib/supabase/client";
import { normalizePatch, syncCalendar, taskKeys } from "@/lib/taskActions";
import { blobToBase64, requestAiParse } from "@/lib/ai/client";
import { applyAiResult } from "@/lib/ai/apply";
import type { Task } from "@/lib/queries";
import { idbStorage, queueAvailable } from "./storage";
import { isNetworkError, toQueued, type NewCapture, type QueuedCapture, type SendOutcome } from "./queue";

const supabase = createClient();

/** Voice clips whose transcription keeps failing (not offline) become a plain inbox note. */
const VOICE_MAX_ATTEMPTS = 3;

interface PgError {
  message: string;
  code?: string;
}

function outcomeOf(error: PgError | null): SendOutcome {
  if (!error) return "ok";
  if (error.code === "23505") return "ok"; // already saved by an earlier attempt
  return isNetworkError(error.message) ? "network" : "error";
}

async function sendTask(item: Extract<QueuedCapture, { kind: "task" }>): Promise<SendOutcome> {
  const row = {
    status: "todo",
    ...normalizePatch({ status: "todo" }, item.fields),
    user_id: item.userId,
    client_id: item.clientId,
  };
  const { data, error } = await supabase.from("tasks").insert(row).select("*").maybeSingle();
  if (!error && !data) return "error"; // silent RLS block
  const outcome = outcomeOf(error);
  if (outcome === "ok") {
    if (data?.due_date) syncCalendar(data as Task);
    await Promise.all(taskKeys(item.userId, item.fields.project_id).map((k) => mutate(k)));
  }
  return outcome;
}

async function sendInbox(item: Extract<QueuedCapture, { kind: "inbox" }>): Promise<SendOutcome> {
  const { data, error } = await supabase
    .from("inbox_items")
    .insert({
      user_id: item.userId,
      client_id: item.clientId,
      body: item.body,
      source: item.source,
      state: "inbox",
      suggested_type: item.suggestedType,
    })
    .select("id");
  if (!error && !data?.length) return "error";
  const outcome = outcomeOf(error);
  if (outcome === "ok") await mutate(`inbox_items:${item.userId}`);
  return outcome;
}

async function sendVoice(item: Extract<QueuedCapture, { kind: "voice" }>): Promise<SendOutcome> {
  let parsed = item.parsed;
  if (!parsed) {
    try {
      parsed = await requestAiParse({ audio: await blobToBase64(item.audio), mimeType: item.mimeType });
    } catch (e) {
      const message = (e as Error).message;
      if (isNetworkError(message)) return "network";
      if (item.attempts + 1 < VOICE_MAX_ATTEMPTS) return "error";
      return sendInbox({
        ...item,
        kind: "inbox",
        body: `Voice note recorded offline (couldn't transcribe: ${message})`,
        suggestedType: "note",
        source: "voice",
      });
    }
    // Keep the transcript (item is already queued) so a retry never calls the AI twice.
    await idbStorage.put({ ...item, parsed });
  }
  if (!parsed.items.length) return "ok";
  await applyAiResult(item.userId, parsed, { source: "voice" });
  return "ok";
}

/** Sends one queued capture. Used by the flusher for items already in IndexedDB. */
export function sendCapture(item: QueuedCapture): Promise<SendOutcome> {
  if (item.kind === "task") return sendTask(item);
  if (item.kind === "inbox") return sendInbox(item);
  return sendVoice(item);
}

export type CaptureResult = "sent" | "queued" | "failed";

type TextCapture = Extract<NewCapture, { kind: "task" | "inbox" }>;

/**
 * Save a typed capture now if possible; if the device is offline or the
 * request can't reach the server, keep it in the offline queue instead.
 * The same client_id is reused, so a request that did land is not duplicated.
 */
export async function captureOrQueue(capture: TextCapture): Promise<CaptureResult> {
  const item = toQueued(capture) as Extract<QueuedCapture, { kind: "task" | "inbox" }>;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (!offline) {
    let outcome: SendOutcome;
    try {
      outcome = item.kind === "task" ? await sendTask(item) : await sendInbox(item);
    } catch (e) {
      outcome = isNetworkError((e as Error)?.message) ? "network" : "error";
    }
    if (outcome === "ok") return "sent";
    if (outcome === "error") return "failed";
  }
  if (!queueAvailable()) return "failed";
  await idbStorage.put(item);
  return "queued";
}

/** Keep a voice clip for transcription once back online. */
export async function queueVoice(userId: string, audio: Blob, mimeType: string): Promise<boolean> {
  if (!queueAvailable()) return false;
  await idbStorage.put(toQueued({ kind: "voice", userId, audio, mimeType }));
  return true;
}
