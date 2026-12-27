"use client";

// Reading answers aloud: off until it is asked for, and remembered on this device.
import { isNative, speak } from "@/lib/native";

const KEY = "sb-smart-aloud";

export const canReadAloud = () => isNative() || (typeof window !== "undefined" && "speechSynthesis" in window);

export function aloudOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setAloud(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Private windows may refuse. The choice then lasts until the box closes.
  }
  if (!on) hush();
}

let talking = false;

export function readAloud(text: string) {
  if (!aloudOn() || !canReadAloud()) return;
  hush();
  talking = true;
  if (isNative()) void speak(text);
  else window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

export function hush() {
  if (!talking) return;
  talking = false;
  if (isNative()) void speak("");
  else window.speechSynthesis.cancel();
}
