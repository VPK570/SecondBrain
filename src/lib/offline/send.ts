"use client";

import { mutate } from "swr";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { deleteTask, normalizePatch, syncCalendar, taskKeys } from "@/lib/taskActions";
import { blobToBase64, requestAiParse } from "@/lib/ai/client";
import { applyAiResult } from "@/lib/ai/apply";
import type { Task } from "@/lib/queries";
import { add, remove } from "./changes";
import { keepChanges } from "./outbox";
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

type QueuedTask = Extract<QueuedCapture, { kind: "task" }>;
type QueuedText = Extract<QueuedCapture, { kind: "task" | "inbox" }>;

const taskRow = (item: QueuedTask) => ({
  status: "todo",
  ...normalizePatch({ status: "todo" }, item.fields),
  client_id: item.clientId,
});

const inboxRow = (item: Extract<QueuedCapture, { kind: "inbox" }>) => ({
  client_id: item.clientId,
  body: item.body,
  source: item.source,
  state: "inbox",
  suggested_type: item.suggestedType,
});

async function sendTask(item: QueuedTask): Promise<{ outcome: SendOutcome; task?: Task }> {
  const { data, error } = await supabase
    .from("tasks")
    .insert({ id: item.clientId, ...taskRow(item), user_id: item.userId })
    .select("*")
    .maybeSingle();
  if (!error && !data) return { outcome: "error" }; // silent RLS block
  const outcome = outcomeOf(error);
  if (outcome === "ok") {
    if (data?.due_date) syncCalendar(data as Task);
    await Promise.all(taskKeys(item.userId, item.fields.project_id).map((k) => mutate(k)));
  }
  return { outcome, task: (data as Task | null) ?? undefined };
}

async function sendInbox(item: Extract<QueuedCapture, { kind: "inbox" }>): Promise<SendOutcome> {
  const { data, error } = await supabase
    .from("inbox_items")
    .insert({ id: item.clientId, ...inboxRow(item), user_id: item.userId })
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
  const { failed, tasks, unsure, notes } = await applyAiResult(item.userId, parsed, { source: "voice" });
  if (!failed && parsed.items.length) return "ok";
  // None of it was saved, so the whole clip can go again without making doubles.
  if (failed && !tasks && !unsure && !notes) return isNetworkError(null) ? "network" : "error";
  // Something is missing, or the AI saw nothing to save in it. Keep the words.
  if (!parsed.transcript.trim()) return "ok";
  return sendInbox({ ...item, kind: "inbox", body: parsed.transcript, suggestedType: "note", source: "voice" });
}

/** Sends one queued capture. Used by the flusher for items already in IndexedDB. */
export async function sendCapture(item: QueuedCapture): Promise<SendOutcome> {
  if (item.kind === "task") return (await sendTask(item)).outcome;
  if (item.kind === "inbox") return sendInbox(item);
  return sendVoice(item);
}

export type CaptureResult = "sent" | "queued" | "failed";

type TextCapture = Extract<NewCapture, { kind: "task" | "inbox" }>;

export interface Captured {
  result: CaptureResult;
  /** The new task, when it reached the database. */
  task?: Task;
  /** Takes it back, wherever it is by then. */
  undo: () => Promise<boolean>;
}

/**
 * Save a typed capture now if possible; if the device is offline or the
 * request can't reach the server, it waits on the device and shows in the lists.
 * The same id is reused, so a request that did land is not duplicated.
 */
export async function capture(input: TextCapture): Promise<Captured> {
  const item = toQueued(input) as QueuedText;
  const undo = () => takeBack(item);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (!offline) {
    let outcome: SendOutcome;
    let task: Task | undefined;
    try {
      if (item.kind === "task") ({ outcome, task } = await sendTask(item));
      else outcome = await sendInbox(item);
    } catch (e) {
      outcome = isNetworkError((e as Error)?.message) ? "network" : "error";
    }
    if (outcome === "ok") return { result: "sent", task, undo };
    if (outcome === "error") return { result: "failed", undo };
  }
  const { userId, clientId } = item;
  const row = item.kind === "task" ? add(userId, "tasks", clientId, taskRow(item)) : add(userId, "inbox_items", clientId, inboxRow(item));
  return { result: (await keepChanges([row])) ? "queued" : "failed", undo };
}

export const captureOrQueue = async (input: TextCapture): Promise<CaptureResult> => (await capture(input)).result;

/** Works wherever it is by then: a deletion waits on the device too, behind what it deletes. */
async function takeBack(item: QueuedText): Promise<boolean> {
  const { clientId, userId } = item;
  if (item.kind === "task") {
    const { title, due_date, project_id } = item.fields;
    return deleteTask(userId, { id: clientId, title, due_date, project_id, status: "todo" });
  }
  const res = await runMutation({
    request: () => supabase.from("inbox_items").delete().eq("id", clientId).select("id"),
    offline: [remove(userId, "inbox_items", clientId)],
    revalidateKeys: [`inbox_items:${userId}`],
    errorMsg: "Couldn't undo that",
  });
  return res.ok;
}

/** Keep a voice clip for transcription once back online. */
export async function queueVoice(userId: string, audio: Blob, mimeType: string): Promise<boolean> {
  if (!queueAvailable()) return false;
  await idbStorage.put(toQueued({ kind: "voice", userId, audio, mimeType }));
  return true;
}
