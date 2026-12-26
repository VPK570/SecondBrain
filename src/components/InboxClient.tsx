"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  Inbox as InboxIcon,
  Lightbulb,
  ListTodo,
  Loader2,
  Wand2,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LoadState } from "@/components/retro";
import { useInboxItems, type InboxItem } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { timeAgo } from "@/lib/timeAgo";
import { runMutation } from "@/lib/mutate";
import { createTask } from "@/lib/taskActions";
import { requestAiParse } from "@/lib/ai/client";
import { applyAiResult, summarize } from "@/lib/ai/apply";
import { toast } from "@/lib/toast";

type Filter = "all" | "task" | "note";

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "task", label: "Tasks" },
  { value: "note", label: "Notes" },
];

function typeMeta(type: InboxItem["suggested_type"]) {
  if (type === "task") return { icon: ListTodo, color: "text-tertiary", dot: "bg-tertiary" };
  if (type === "idea") return { icon: Lightbulb, color: "text-secondary", dot: "bg-secondary" };
  return { icon: StickyNote, color: "text-primary", dot: "bg-primary" };
}

export function InboxClient() {
  const { id: userId } = useUser();
  const supabase = createClient();
  const inbox = useInboxItems(userId);
  const { items } = inbox;
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);

  const inboxItems = useMemo(
    () => items.filter((item) => item.state === "inbox"),
    [items]
  );
  const visibleItems = useMemo(
    () =>
      filter === "all"
        ? inboxItems
        : inboxItems.filter((item) =>
            filter === "note"
              ? item.suggested_type === "note" || item.suggested_type === "idea"
              : item.suggested_type === "task"
          ),
    [filter, inboxItems]
  );

  const total = inboxItems.length + items.filter((item) => item.state !== "inbox").length;
  const processed = total - inboxItems.length;
  const progress = total === 0 ? 100 : Math.round((processed / total) * 100);

  const inboxKey = `inbox_items:${userId}`;

  function markProcessed(list: InboxItem[] | undefined, id: string, patch: Partial<InboxItem>) {
    return (list ?? []).map((i) => (i.id === id ? { ...i, ...patch } : i));
  }

  async function convertToTask(item: InboxItem) {
    setBusyId(item.id);
    const task = await createTask(userId, { title: item.body.slice(0, 200) }, { successMsg: "Task created" });
    if (task) {
      const patch = {
        state: "converted" as const,
        converted_task_id: task.id,
        suggested_type: "task" as const,
        processed_at: new Date().toISOString(),
      };
      await runMutation<InboxItem[]>({
        key: inboxKey,
        optimistic: (list) => markProcessed(list, item.id, patch),
        request: () => supabase.from("inbox_items").update(patch).eq("id", item.id).select("id"),
        errorMsg: "Task created, but the inbox item wasn't cleared",
      });
    }
    setBusyId(null);
  }

  function isAiProcessed(item: InboxItem) {
    return Boolean((item.extracted_data as { ai_processed?: boolean } | null)?.ai_processed);
  }

  /** Send one inbox item through the AI and file the results. Returns false on failure. */
  async function processWithAi(item: InboxItem, quiet = false) {
    setBusyId(item.id);
    try {
      const result = await requestAiParse({ text: item.body });
      if (result.items.length === 0) {
        if (!quiet) toast.info("The AI found nothing actionable in that item.");
        return true;
      }
      const summary = await applyAiResult(userId, result, { source: "ai", sourceItemId: item.id });
      if (!quiet) (summary.failed ? toast.error : toast.success)(summarize(summary));
      return summary.failed === 0;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "AI processing failed");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function processAll() {
    const queue = inboxItems.filter((i) => !isAiProcessed(i));
    setBulkProgress({ done: 0, total: queue.length });
    let ok = 0;
    for (let index = 0; index < queue.length; index++) {
      if (await processWithAi(queue[index], true)) ok++;
      else break; // stop on first failure (quota, offline…)
      setBulkProgress({ done: index + 1, total: queue.length });
    }
    setBulkProgress(null);
    if (ok) toast.success(`Processed ${ok} item${ok > 1 ? "s" : ""}. Check Today and Review.`);
  }

  async function archive(item: InboxItem, state: "converted" | "dismissed") {
    setBusyId(item.id);
    const patch = {
      state,
      processed_at: new Date().toISOString(),
      ...(state === "converted" ? { suggested_type: "note" as const } : {}),
    };
    await runMutation<InboxItem[]>({
      key: inboxKey,
      optimistic: (list) => markProcessed(list, item.id, patch),
      request: () => supabase.from("inbox_items").update(patch).eq("id", item.id).select("id"),
      errorMsg: "Couldn't update inbox item",
    });
    setBusyId(null);
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[720px] flex-col gap-lg px-gutter pb-lg pt-md md:px-margin-desktop">
      <section className="flex flex-col gap-xs pt-2">
        <div className="flex items-center gap-sm">
          <h1 className="font-headline-lg-mobile text-headline-lg-mobile tracking-tight text-on-surface">
            Inbox
          </h1>
          <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 font-label-md text-label-md font-medium tracking-wide text-primary">
            {inbox.status === "ready" ? inboxItems.length : "…"}
          </span>
        </div>
        <p className="font-body-md text-body-md text-on-surface-variant">
          Clear your mind. One thought at a time.
        </p>
        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-surface-container">
          <div
            className="h-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>

      {inboxItems.filter((i) => !isAiProcessed(i)).length >= 2 && (
        <button
          type="button"
          onClick={processAll}
          disabled={bulkProgress !== null || busyId !== null}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-md font-label-md text-label-md text-primary transition-colors hover:bg-primary/15 disabled:opacity-60"
        >
          {bulkProgress ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Processing {bulkProgress.done + 1} of {bulkProgress.total}…
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" /> Sort everything with AI
            </>
          )}
        </button>
      )}

      <div className="-mx-gutter flex items-center gap-sm overflow-x-auto px-gutter py-1 no-scrollbar md:mx-0 md:px-0" role="tablist">
        {filters.map((option) => {
          const active = filter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(option.value)}
              className={`flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-4 font-label-md text-label-md font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? "bg-primary text-on-primary shadow-sm shadow-primary/20"
                  : "bg-surface-container text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <LoadState of={[inbox]}>
      {visibleItems.length === 0 ? (
        <div className="flex flex-col items-center gap-sm rounded-xl border border-outline-variant/60 bg-surface-container-low px-md py-xl text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-container/15 text-primary">
            {inboxItems.length === 0 ? <Sparkles className="h-7 w-7" /> : <InboxIcon className="h-7 w-7" />}
          </div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface">
            {inboxItems.length === 0 ? "Inbox zero" : "Nothing in this filter"}
          </h2>
          <p className="max-w-xs font-body-md text-body-md text-on-surface-variant">
            {inboxItems.length === 0
              ? "Everything is clarified. Capture a new thought whenever it arrives."
              : "Try another filter or capture something new."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-md">
          {visibleItems.map((item) => {
            const meta = typeMeta(item.suggested_type);
            const busy = busyId === item.id;
            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-xl bg-surface-container shadow-sm transition-colors"
              >
                <div className="flex flex-col p-md">
                  <span className="mb-2 flex items-center gap-1.5 font-label-sm text-label-sm text-on-surface-variant">
                    <span className={`inline-block h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                    Captured {timeAgo(item.created_at)}
                  </span>
                  <div className="flex items-start gap-sm">
                    <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-high ${meta.color}`}>
                      <meta.icon className="h-5 w-5" />
                    </div>
                    <p className="font-body-md text-body-md leading-relaxed text-on-surface">
                      {item.body}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-surface-container-low/50 px-md py-sm">
                  <button
                    type="button"
                    onClick={() => convertToTask(item)}
                    disabled={busy}
                    className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary-container px-3.5 font-label-sm text-label-sm font-medium text-on-primary-container shadow-sm transition-all hover:bg-primary active:scale-95 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-[18px] w-[18px]" />
                    Task
                  </button>
                  {!isAiProcessed(item) && (
                    <button
                      type="button"
                      onClick={() => processWithAi(item)}
                      disabled={busy || bulkProgress !== null}
                      title="Sort with AI"
                      aria-label="Sort with AI"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-primary transition-colors hover:bg-surface-bright disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => archive(item, "converted")}
                    disabled={busy}
                    title="Keep as note"
                    aria-label="Keep as note"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-bright hover:text-on-surface disabled:opacity-50"
                  >
                    <StickyNote className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => archive(item, "dismissed")}
                    disabled={busy}
                    title="Dismiss"
                    aria-label="Dismiss"
                    className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant transition-colors hover:bg-error-container hover:text-error disabled:opacity-50"
                  >
                    <CheckCheck className="h-5 w-5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      </LoadState>

      <Link
        href="/today"
        className="mt-auto flex items-center justify-between rounded-xl border border-outline-variant/60 bg-surface-container-low p-md text-on-surface-variant transition-colors hover:bg-surface-container"
      >
        <span className="flex items-center gap-2 font-body-md text-body-md">
          <Sparkles className="h-4 w-4 text-primary" />
          Ready to focus? Head to Today.
        </span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
