"use client";

import { useEffect, useRef, useState } from "react";
import { blobToBase64, requestAiParse } from "@/lib/ai/client";
import type { AiItem } from "@/lib/ai/schema";
import { isNative, listen, stopListening } from "@/lib/native";
import { isNetworkError } from "@/lib/offline/queue";
import { queueVoice } from "@/lib/offline/send";
import { hush } from "@/lib/smart/aloud";
import { useRecorder } from "./useRecorder";

export type VoicePhase =
  | "off"
  /** Waiting for the user to allow the microphone. */
  | "asking"
  | "listening"
  /** Turning a recording into words. */
  | "writing";

export interface VoiceTrouble {
  message: string;
  /** The app's own settings page can fix it. */
  settings: boolean;
}

interface VoiceOptions {
  userId: string;
  /** `items` is what the AI made of it, on the website only. */
  onHeard: (words: string, items?: AiItem[]) => void;
  onTrouble: (trouble: VoiceTrouble) => void;
  /** There is no connection, so the recording waits on this device. */
  onKept: () => void;
}

/** Speech to words: on the phone itself in the app, and through a recording on the website. */
export function useVoice({ userId, onHeard, onTrouble, onKept }: VoiceOptions) {
  const [phase, setPhase] = useState<VoicePhase>("off");
  const recorder = useRecorder();
  const cancelled = useRef(false);

  useEffect(() => {
    return () => {
      cancelled.current = true;
      if (isNative()) void stopListening();
    };
  }, []);

  async function onPhone() {
    setPhase("listening");
    const words = (await listen()).trim();
    if (!cancelled.current && words) onHeard(words);
  }

  async function onWebsite() {
    setPhase("asking");
    const clip = await recorder.start(() => setPhase("listening"));
    if (!clip || cancelled.current) return;
    setPhase("writing");
    if (navigator.onLine === false && (await queueVoice(userId, clip.audio, clip.mimeType))) return onKept();
    try {
      const heard = await requestAiParse({ audio: await blobToBase64(clip.audio), mimeType: clip.mimeType });
      if (cancelled.current) return;
      if (!heard.transcript.trim()) throw new Error("I didn't catch that. Try again?");
      onHeard(heard.transcript.trim(), heard.items);
    } catch (e) {
      if (isNetworkError((e as Error)?.message) && (await queueVoice(userId, clip.audio, clip.mimeType))) return onKept();
      throw e;
    }
  }

  async function start() {
    if (phase !== "off") return;
    cancelled.current = false;
    hush();
    try {
      await (isNative() ? onPhone() : onWebsite());
    } catch (e) {
      if (!cancelled.current) {
        const message = e instanceof Error ? e.message : "I couldn't hear that. You can type instead.";
        onTrouble({ message, settings: isNative() && /microphone/i.test(message) && /allow/i.test(message) });
      }
    } finally {
      setPhase("off");
    }
  }

  function finish(keep: boolean) {
    cancelled.current = !keep;
    if (isNative()) void stopListening();
    else recorder.stop(keep);
  }

  return { phase, start, stop: () => finish(true), cancel: () => finish(false), seconds: recorder.seconds, meterRef: recorder.meterRef };
}
