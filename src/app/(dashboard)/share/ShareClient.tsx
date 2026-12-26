"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Inbox, Loader2, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { useUser } from "@/lib/session";
import { buildShareBody } from "@/lib/shareBody";

type State = "saving" | "saved" | "error" | "empty";

export function ShareClient() {
  const { id: userId } = useUser();
  const params = useSearchParams();
  // Kept from the first render: the address is cleaned after saving.
  const [body] = useState(() =>
    buildShareBody({
      title: params.get("title") ?? undefined,
      text: params.get("text") ?? undefined,
      url: params.get("url") ?? undefined,
    })
  );
  const [state, setState] = useState<State>(body ? "saving" : "empty");
  const started = useRef(false);

  async function save() {
    setState("saving");
    const supabase = createClient();
    const res = await runMutation({
      request: () =>
        supabase
          .from("inbox_items")
          .insert({ user_id: userId, body, source: "share", state: "inbox", suggested_type: "note" })
          .select("id"),
      revalidateKeys: [`inbox_items:${userId}`],
      errorMsg: "Couldn't save shared item",
    });
    setState(res.ok ? "saved" : "error");
    // Drop the query string so a reload doesn't save it twice.
    if (res.ok) window.history.replaceState(null, "", "/share");
  }

  useEffect(() => {
    if (!body || started.current) return;
    started.current = true;
    void save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-[480px] flex-col items-center justify-center gap-md px-gutter text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-container/15 text-primary">
        {state === "saving" ? <Loader2 className="h-7 w-7 animate-spin" /> : state === "saved" ? <Check className="h-7 w-7" /> : <Inbox className="h-7 w-7" />}
      </div>
      <h1 className="font-headline-sm text-headline-sm text-on-surface">
        {state === "saving" && "Saving to Inbox…"}
        {state === "saved" && "Saved to Inbox"}
        {state === "error" && "Couldn't save"}
        {state === "empty" && "Nothing was shared"}
      </h1>
      {body && (
        <p className="max-h-40 w-full overflow-hidden whitespace-pre-wrap break-words rounded-xl bg-surface-container p-md text-left font-body-md text-body-md text-on-surface-variant">
          {body}
        </p>
      )}
      <div className="flex gap-sm">
        {state === "error" && (
          <button
            type="button"
            onClick={save}
            className="flex h-11 items-center gap-2 rounded-xl bg-primary-container px-md font-label-md text-label-md text-on-primary-container"
          >
            <RotateCcw className="h-4 w-4" /> Retry
          </button>
        )}
        <Link
          href="/inbox"
          className="flex h-11 items-center rounded-xl bg-surface-container-high px-md font-label-md text-label-md text-on-surface"
        >
          Open Inbox
        </Link>
      </div>
    </div>
  );
}
