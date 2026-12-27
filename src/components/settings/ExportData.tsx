"use client";

import { useState } from "react";
import { Button, Section } from "@/components/retro";
import { apiFetch } from "@/lib/api";
import { dayKey } from "@/lib/dates";
import { isNative, saveFile } from "@/lib/native";
import { toast } from "@/lib/toast";

/** Hands a file to the browser's downloads. */
function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers only start reading it a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function exportAll() {
  const res = await apiFetch("/api/export").catch(() => null);
  if (!res?.ok) throw new Error(navigator.onLine ? "Your data couldn't be exported. Please try again." : "You're offline. Connect and try again.");
  const text = await res.text();
  const name = `second-brain-${dayKey(new Date())}.json`;
  const type = "application/json";
  if (!isNative()) download(name, type, text);
  else if (await saveFile(name, type, text)) toast.success("Your data is saved");
}

export function ExportData() {
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true);
    await exportAll().catch((e: Error) => toast.error(e.message));
    setBusy(false);
  }
  return (
    <Section title="Your data">
      <p className="text-body-md text-dim">Take your data with you as one JSON file.</p>
      <Button className="ml-[3px] mt-4" busy={busy} onClick={() => void start()}>
        {busy ? "Getting it ready..." : "Export"}
      </Button>
    </Section>
  );
}
