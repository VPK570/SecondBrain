"use client";

import { apiFetch } from "@/lib/api";
import type { AiParseResult } from "./schema";

export interface AiParseResponse extends AiParseResult {
  usage?: { used: number; limit: number };
}

function localNow() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Call /api/ai/parse with the device's local time. Throws Error(message) on failure. */
export async function requestAiParse(input: { text?: string; audio?: string; mimeType?: string }): Promise<AiParseResponse> {
  let res: Response;
  try {
    res = await apiFetch("/api/ai/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, tzOffsetMinutes: new Date().getTimezoneOffset(), localNow: localNow() }),
    });
  } catch {
    throw new Error("You're offline or the server can't be reached.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `AI request failed (${res.status})`);
  return json as AiParseResponse;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result ?? "");
      resolve(s.slice(s.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Couldn't read recording"));
    reader.readAsDataURL(blob);
  });
}

/** First recording format this browser supports (Chrome: webm/opus, iOS Safari: mp4/aac). */
export function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/aac"];
  return candidates.find((t) => MediaRecorder.isTypeSupported?.(t));
}
