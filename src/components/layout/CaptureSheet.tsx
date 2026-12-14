"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Lightbulb, ListTodo, StickyNote } from "lucide-react";
import { useSWRConfig } from "swr";
import { createClient } from "@/lib/supabase/client";
import { BottomSheet } from "./BottomSheet";

type CaptureType = "task" | "note" | "idea";

const intents: { value: CaptureType; label: string; icon: typeof ListTodo }[] = [
  { value: "task", label: "Task", icon: ListTodo },
  { value: "note", label: "Note", icon: StickyNote },
  { value: "idea", label: "Idea", icon: Lightbulb },
];

interface CaptureSheetProps {
  open: boolean;
  onClose: () => void;
}

export function CaptureSheet({ open, onClose }: CaptureSheetProps) {
  const supabase = useMemo(() => createClient(), []);
  const { mutate } = useSWRConfig();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [type, setType] = useState<CaptureType>("note");
  const [userId, setUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSaved(false);
    setError(null);
    supabase.auth.getUser().then(({ data: { user } }) => setUserId(user?.id ?? null));
  }, [open, supabase]);

  const save = useCallback(
    async (keepOpen = false) => {
      if (!body.trim() || saving) return;
      setSaving(true);
      setError(null);

      const uid = userId ?? (await supabase.auth.getUser()).data.user?.id;
      if (!uid) {
        setSaving(false);
        setError("You need to sign in to capture.");
        return;
      }

      const { error: insertError } = await supabase
        .from("inbox_items")
        .insert({
          user_id: uid,
          body: body.trim(),
          source: "typed",
          state: "inbox",
          suggested_type: type,
        });

      setSaving(false);
      if (insertError) {
        setError(insertError.message);
        return;
      }

      await mutate(`inbox_items:${uid}`);

      setSaved(true);
      setBody("");
      if (keepOpen) {
        textareaRef.current?.focus();
        setTimeout(() => setSaved(false), 1800);
      } else {
        setTimeout(() => {
          setSaved(false);
          onClose();
        }, 500);
      }
    },
    [body, onClose, saving, supabase, type, userId, mutate]
  );

  return (
    <BottomSheet open={open} onClose={onClose} title="Quick Capture" initialFocusRef={textareaRef}>
      <div className="flex flex-col gap-md">
        <div className="rounded-xl bg-surface-container p-md shadow-sm">
          <label htmlFor="capture-input" className="sr-only">
            Quick capture content
          </label>
          <textarea
            ref={textareaRef}
            id="capture-input"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                save();
              }
            }}
            rows={5}
            placeholder="What's on your mind?"
            className="w-full resize-none bg-transparent font-headline-md text-headline-md leading-relaxed tracking-tight text-on-surface placeholder:text-outline/60 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <span className="text-label-sm font-label-sm uppercase tracking-wider text-on-surface-variant">
            Intent Type
          </span>
          <div className="flex items-center gap-xs overflow-x-auto pb-1 no-scrollbar" role="radiogroup" aria-label="Intent type">
            {intents.map((intent) => {
              const active = type === intent.value;
              return (
                <button
                  key={intent.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setType(intent.value)}
                  className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-label-md font-label-md transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <intent.icon className="h-4 w-4" />
                  {intent.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-error-container px-sm py-xs font-body-sm text-body-sm text-on-error-container">
            {error}
          </p>
        )}

        {saved && (
          <p role="status" className="flex items-center gap-2 rounded-lg bg-secondary-container px-sm py-xs font-label-md text-label-md text-on-secondary-container">
            <Check className="h-4 w-4" /> Captured to Inbox
          </p>
        )}

        <div className="flex flex-col gap-xs pt-xs">
          <button
            type="button"
            onClick={() => save(false)}
            disabled={!body.trim() || saving}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-container font-headline-sm text-headline-sm font-semibold text-on-primary-container shadow-md transition-all hover:bg-secondary active:scale-[0.99] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save to Inbox"}
            {!saving && <ArrowRight className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={() => save(true)}
            disabled={!body.trim() || saving}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl font-body-md text-body-md text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
          >
            Save &amp; add another
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
