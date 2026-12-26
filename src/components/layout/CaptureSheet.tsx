"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, Flag, Folder, Lightbulb, ListTodo, StickyNote } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useProjects } from "@/lib/queries";
import { captureOrQueue, queueVoice } from "@/lib/offline/send";
import { formatDueChip, parseQuickAdd } from "@/lib/parseQuickAdd";
import { toast } from "@/lib/toast";
import { VoiceRecorder } from "@/components/shared/VoiceRecorder";
import { applyAiResult, summarize } from "@/lib/ai/apply";
import type { AiParseResponse } from "@/lib/ai/client";
import { Sheet } from "@/components/retro/Sheet";

type CaptureType = "task" | "note" | "idea";

const intents: { value: CaptureType; label: string; icon: typeof ListTodo }[] = [
  { value: "task", label: "Task", icon: ListTodo },
  { value: "note", label: "Note", icon: StickyNote },
  { value: "idea", label: "Idea", icon: Lightbulb },
];

interface CaptureSheetProps {
  open: boolean;
  onClose: () => void;
  /** Text to start with, from useCapture().open(text). */
  initialText?: string;
}

export function CaptureSheet({ open, onClose, initialText }: CaptureSheetProps) {
  const supabase = useMemo(() => createClient(), []);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [chosenType, setChosenType] = useState<CaptureType | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const { projects } = useProjects(userId ?? undefined);

  useEffect(() => {
    if (!open) return;
    setSaved(null);
    if (initialText) setBody(initialText);
    // getSession reads the stored session, so it also works offline. RLS still checks every write.
    supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user.id ?? null));
  }, [open, supabase, initialText]);

  const parsed = useMemo(() => parseQuickAdd(body, projects), [body, projects]);
  const hasTaskSignals = Boolean(parsed.dueDate || parsed.priority || parsed.project);
  // Dates, !priority or #project imply a task unless the user picked a type.
  const type: CaptureType = chosenType ?? (hasTaskSignals ? "task" : "note");
  const dueChip = formatDueChip(parsed);

  const save = useCallback(
    async (keepOpen = false) => {
      if (!body.trim() || saving) return;
      setSaving(true);

      const uid = userId ?? (await supabase.auth.getSession()).data.session?.user.id;
      if (!uid) {
        setSaving(false);
        toast.error("You need to sign in to capture.");
        return;
      }

      const result =
        type === "task"
          ? await captureOrQueue({
              kind: "task",
              userId: uid,
              fields: {
                title: parsed.title || body.trim(),
                due_date: parsed.dueDate,
                priority: parsed.priority ?? undefined,
                project_id: parsed.project?.id ?? null,
              },
            })
          : await captureOrQueue({ kind: "inbox", userId: uid, body: body.trim(), suggestedType: type, source: "typed" });

      const ok = result !== "failed";
      let message = type === "task" ? (dueChip ? `Task added · ${dueChip}` : "Task added") : "Captured to Inbox";
      if (result === "queued") message = "Saved offline · will sync when you're back online";
      if (result === "failed") toast.error(type === "task" ? "Couldn't create task" : "Couldn't capture");

      setSaving(false);
      if (!ok) return;

      setSaved(message);
      setBody("");
      setChosenType(null);
      if (keepOpen) {
        textareaRef.current?.focus();
        setTimeout(() => setSaved(null), 1800);
      } else {
        setTimeout(() => {
          setSaved(null);
          onClose();
        }, 500);
      }
    },
    [body, onClose, saving, supabase, type, userId, parsed, dueChip]
  );

  const handleVoiceResult = useCallback(
    async (result: AiParseResponse) => {
      const uid = userId ?? (await supabase.auth.getSession()).data.session?.user.id;
      if (!uid) {
        toast.error("You need to sign in to capture.");
        return;
      }
      if (result.items.length === 0) {
        toast.info(result.transcript ? `Heard “${result.transcript}” but found nothing to add.` : "Didn't catch anything.");
        return;
      }
      const summary = await applyAiResult(uid, result, { source: "voice" });
      if (summary.failed === 0) {
        toast.success(summarize(summary));
        onClose();
      } else {
        toast.error(summarize(summary));
      }
    },
    [userId, supabase, onClose]
  );

  const handleOfflineVoice = useCallback(
    async (audio: Blob, mimeType: string) => {
      const uid = userId ?? (await supabase.auth.getSession()).data.session?.user.id;
      if (!uid || !(await queueVoice(uid, audio, mimeType))) return false;
      toast.info("You're offline. The recording is saved and will be processed when you're back online.");
      onClose();
      return true;
    },
    [userId, supabase, onClose]
  );

  return (
    <Sheet open={open} onClose={onClose} title="Quick Capture" initialFocus={textareaRef}>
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
              // Enter saves and keeps the sheet open for the next item;
              // Shift+Enter inserts a newline; Cmd/Ctrl+Enter saves and closes.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                save(!(event.metaKey || event.ctrlKey));
              }
            }}
            rows={5}
            enterKeyHint="send"
            placeholder="What's on your mind? Try: call mom tomorrow 5pm !high #home"
            className="w-full resize-none bg-transparent font-headline-md text-headline-md leading-relaxed tracking-tight text-on-surface placeholder:text-outline/60 focus:outline-none"
          />
          {(dueChip || parsed.priority || parsed.project || parsed.unknownProject) && (
            <div className="mt-xs flex flex-wrap gap-1.5" aria-label="Detected details">
              {dueChip && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 font-label-sm text-label-sm text-primary">
                  <CalendarDays className="h-3.5 w-3.5" /> {dueChip}
                </span>
              )}
              {parsed.priority && (
                <span className="inline-flex items-center gap-1 rounded-full bg-tertiary/15 px-2 py-0.5 font-label-sm text-label-sm text-tertiary">
                  <Flag className="h-3.5 w-3.5" /> {parsed.priority}
                </span>
              )}
              {parsed.project && (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary/15 px-2 py-0.5 font-label-sm text-label-sm text-secondary">
                  <Folder className="h-3.5 w-3.5" /> {parsed.project.title}
                </span>
              )}
              {parsed.unknownProject && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                  No project “{parsed.unknownProject}”
                </span>
              )}
            </div>
          )}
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
                  onClick={() => setChosenType(intent.value)}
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

        {saved && (
          <p role="status" className="flex items-center gap-2 rounded-lg bg-secondary-container px-sm py-xs font-label-md text-label-md text-on-secondary-container">
            <Check className="h-4 w-4" /> {saved}
          </p>
        )}

        <div className="flex flex-col gap-xs pt-xs">
          <button
            type="button"
            onClick={() => save(false)}
            disabled={!body.trim() || saving}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-container font-headline-sm text-headline-sm font-semibold text-on-primary-container shadow-md transition-all hover:bg-secondary active:scale-[0.99] disabled:opacity-50"
          >
            {saving ? "Saving..." : type === "task" ? "Add task" : "Save to Inbox"}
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
          <VoiceRecorder
            onResult={handleVoiceResult}
            onError={(message) => toast.error(message)}
            onOffline={handleOfflineVoice}
          />
        </div>
      </div>
    </Sheet>
  );
}
