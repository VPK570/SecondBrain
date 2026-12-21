"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, X } from "lucide-react";
import { blobToBase64, pickAudioMimeType, requestAiParse, type AiParseResponse } from "@/lib/ai/client";

const MAX_SECONDS = 60;

type Phase = "idle" | "requesting" | "recording" | "processing";

interface VoiceRecorderProps {
  onResult: (result: AiParseResponse) => void | Promise<void>;
  onError: (message: string) => void;
  /** Called with the clip when the device is offline; return true if it was kept for later. */
  onOffline?: (audio: Blob, mimeType: string) => Promise<boolean>;
}

/**
 * Records with MediaRecorder (works in installed PWAs on iOS and Android,
 * unlike the Web Speech API) and sends the audio to /api/ai/parse.
 */
export function VoiceRecorder({ onResult, onError, onOffline }: VoiceRecorderProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    timerRef.current = null;
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => () => {
    cancelledRef.current = true;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    cleanup();
  }, [cleanup]);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stop();
  }, [stop]);

  async function start() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError("Voice recording isn't supported in this browser.");
      return;
    }
    setPhase("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      setPhase("idle");
      const name = (e as DOMException)?.name;
      onError(
        name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it in your browser or phone settings, then try again."
          : "Couldn't access the microphone."
      );
      return;
    }

    streamRef.current = stream;
    cancelledRef.current = false;
    chunksRef.current = [];
    const mimeType = pickAudioMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = async () => {
      cleanup();
      if (cancelledRef.current) {
        setPhase("idle");
        return;
      }
      const type = (recorder.mimeType || mimeType || "audio/webm").split(";")[0];
      const blob = new Blob(chunksRef.current, { type });
      if (blob.size < 1000) {
        setPhase("idle");
        onError("That recording was too short.");
        return;
      }
      setPhase("processing");
      try {
        if (onOffline && navigator.onLine === false && (await onOffline(blob, type))) return;
        const audio = await blobToBase64(blob);
        const result = await requestAiParse({ audio, mimeType: type });
        await onResult(result);
      } catch (e) {
        const message = e instanceof Error ? e.message : "Couldn't process the recording.";
        // requestAiParse throws this when fetch itself failed.
        if (onOffline && /offline|can't be reached/i.test(message) && (await onOffline(blob, type).catch(() => false))) return;
        onError(message);
      } finally {
        setPhase("idle");
      }
    };

    // Level meter
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
        setLevel(Math.min(1, peak / 64));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Meter is cosmetic.
    }

    setSeconds(0);
    const startedAt = Date.now();
    timerRef.current = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);

    recorder.start(1000);
    setPhase("recording");
  }

  if (phase === "recording") {
    return (
      <div className="flex items-center gap-sm rounded-xl bg-error-container/30 p-sm" role="status" aria-live="polite">
        <span className="relative flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-error opacity-60" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-error" />
        </span>
        <span className="font-label-md text-label-md tabular-nums text-on-surface">
          0:{String(seconds).padStart(2, "0")} / 1:00
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high" aria-hidden="true">
          <div className="h-full bg-primary transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
        </div>
        <button
          type="button"
          onClick={cancel}
          aria-label="Cancel recording"
          className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high"
        >
          <X className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={stop}
          aria-label="Stop and process recording"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-error text-on-error"
        >
          <Square className="h-4 w-4 fill-current" />
        </button>
      </div>
    );
  }

  const busy = phase === "processing" || phase === "requesting";
  return (
    <button
      type="button"
      onClick={start}
      disabled={busy}
      aria-label={phase === "processing" ? "Processing recording" : "Record a voice note"}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-container font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-60"
    >
      {phase === "processing" ? (
        <>
          <Loader2 className="h-5 w-5 animate-spin" /> Understanding…
        </>
      ) : (
        <>
          <Mic className="h-5 w-5 text-primary" /> {phase === "requesting" ? "Allow microphone…" : "Speak instead"}
        </>
      )}
    </button>
  );
}
