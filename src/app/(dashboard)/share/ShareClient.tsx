"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, ButtonLink, Mon, Page, PageTop, Section } from "@/components/retro";
import { captureOrQueue, type CaptureResult } from "@/lib/offline/send";
import { useUser } from "@/lib/session";
import { buildShareBody } from "@/lib/shareBody";

const TITLES: Record<CaptureResult | "saving", string> = {
  saving: "Saving...",
  sent: "Saved to your inbox",
  queued: "Kept on this phone. It goes to your inbox when you are online.",
  failed: "This couldn't be saved. Try again in a moment.",
};

/**
 * Saves what another app shared. The website's share menu and the Android app
 * both put it in the address. It stays there until it is saved, so a reload tries again.
 */
export function ShareClient() {
  const { id: userId } = useUser();
  const params = useSearchParams();
  const incoming = buildShareBody({ title: params.get("title"), text: params.get("text"), url: params.get("url") });
  const [body, setBody] = useState("");
  const [state, setState] = useState<CaptureResult | "saving">("saving");
  const saving = useRef("");

  const save = useCallback(
    async (text: string) => {
      if (saving.current === text) return;
      saving.current = text;
      setBody(text);
      setState("saving");
      const result = await captureOrQueue({ kind: "inbox", userId, body: text, suggestedType: "note", source: "share" }).catch(
        (): CaptureResult => "failed"
      );
      // Something else was shared in the meantime, and that is on screen now.
      if (saving.current !== text) return;
      saving.current = "";
      setState(result);
      // Not history.state: with it, Next.js wouldn't notice, and sharing the same thing again would do nothing.
      if (result !== "failed") window.history.replaceState(null, "", "/share");
    },
    [userId]
  );

  useEffect(() => {
    if (incoming) void save(incoming);
  }, [incoming, save]);

  const text = body || incoming;
  return (
    <Page>
      <PageTop title="Shared" back="/inbox" />
      <Section>
        <div role="status" className="flex items-center gap-3.5">
          <Mon name="scribb" size={64} className={text && state === "sent" ? "animate-hop" : undefined} />
          <p className="min-w-0 flex-1 font-pixel text-pixel-lg">
            {text ? TITLES[state] : "Nothing was shared. Pick Second Brain in another app's share menu."}
          </p>
        </div>
        {text && (
          <p className="pixel-box mx-[3px] mt-5 max-h-[45vh] overflow-y-auto whitespace-pre-wrap break-words bg-panel p-3.5 text-body-md">
            {text}
          </p>
        )}
        <div className="mx-[3px] mt-6 flex flex-wrap gap-3">
          {text && state === "failed" && (
            <Button variant="main" icon="loop" onClick={() => void save(text)}>
              Try again
            </Button>
          )}
          <ButtonLink href="/inbox" variant={state === "failed" ? "plain" : "main"}>
            Open inbox
          </ButtonLink>
          <ButtonLink href="/today">Go to Today</ButtonLink>
        </div>
      </Section>
    </Page>
  );
}
