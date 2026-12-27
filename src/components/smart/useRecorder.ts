"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickAudioMimeType } from "@/lib/ai/client";

export const MAX_SECONDS = 60;
/** Smaller than this, nothing was said. */
const MIN_BYTES = 1000;

/** Moves an element's width with the loudness, without rendering 60 times a second. */
function followLevel(stream: MediaStream, bar: () => HTMLElement | null): () => void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audio = new Ctx();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 256;
    audio.createMediaStreamSource(stream).connect(analyser);
    const levels = new Uint8Array(analyser.frequencyBinCount);
    let frame = 0;
    const draw = () => {
      analyser.getByteTimeDomainData(levels);
      const peak = levels.reduce((max, level) => Math.max(max, Math.abs(level - 128)), 0);
      const element = bar();
      if (element) element.style.width = `${Math.round(Math.min(1, peak / 64) * 100)}%`;
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      audio.close().catch(() => undefined);
    };
  } catch {
    // Only decoration.
    return () => undefined;
  }
}

/**
 * Records with MediaRecorder, which works in installed web apps on iOS and
 * Android, unlike the Web Speech API. start() resolves with the clip after
 * stop(), or null after cancel(), and throws an Error to show to the user.
 */
export function useRecorder() {
  const [seconds, setSeconds] = useState(0);
  const meterRef = useRef<HTMLSpanElement>(null);
  const session = useRef<{ stop: (keep: boolean) => void } | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      session.current?.stop(false);
    };
  }, []);

  const start = useCallback(async (onStarted: () => void): Promise<{ audio: Blob; mimeType: string } | null> => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("This browser can't record sound. You can type instead.");
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const refused = (e as DOMException)?.name === "NotAllowedError";
      throw new Error(
        refused
          ? "The microphone is turned off for this site. You can allow it in your browser's site settings, or keep typing."
          : "I couldn't reach a microphone. You can type instead."
      );
    }
    const free = () => stream.getTracks().forEach((track) => track.stop());
    if (gone.current) {
      free();
      return null;
    }

    const wanted = pickAudioMimeType();
    const recorder = new MediaRecorder(stream, wanted ? { mimeType: wanted } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => data.size > 0 && chunks.push(data);
    const unfollow = followLevel(stream, () => meterRef.current);
    const startedAt = Date.now();
    setSeconds(0);

    const kept = await new Promise<boolean>((resolve) => {
      let keep = true;
      const timer = setInterval(() => {
        const passed = Math.floor((Date.now() - startedAt) / 1000);
        setSeconds(passed);
        if (passed >= MAX_SECONDS) session.current?.stop(true);
      }, 250);
      recorder.onstop = () => {
        clearInterval(timer);
        unfollow();
        free();
        session.current = null;
        resolve(keep);
      };
      session.current = {
        stop: (wantsIt) => {
          keep = wantsIt;
          if (recorder.state === "recording") recorder.stop();
        },
      };
      recorder.start(1000);
      onStarted();
    });

    if (!kept) return null;
    const mimeType = (recorder.mimeType || wanted || "audio/webm").split(";")[0];
    const audio = new Blob(chunks, { type: mimeType });
    if (audio.size < MIN_BYTES) throw new Error("That was too short to hear. Try again?");
    return { audio, mimeType };
  }, []);

  const stop = useCallback((keep: boolean) => session.current?.stop(keep), []);
  return { start, stop, seconds, meterRef };
}
