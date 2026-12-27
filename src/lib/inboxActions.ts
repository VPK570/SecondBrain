"use client";

// What can be done with something saved to sort later. The inbox item itself is
// never removed from the database, only marked, so each of these has an Undo.
import { applyAiResult, detailsToContent, summarize } from "@/lib/ai/apply";
import { requestAiParse } from "@/lib/ai/client";
import { runMutation } from "@/lib/mutate";
import { createNoteFromInbox, deleteNote } from "@/lib/notes";
import { textToTask } from "@/lib/noteText";
import { edit } from "@/lib/offline/changes";
import type { InboxItem } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import { createTask, deleteTask } from "@/lib/taskActions";
import { toast } from "@/lib/toast";

const supabase = createClient();

type InboxPatch = Partial<Pick<InboxItem, "state" | "suggested_type" | "converted_task_id" | "processed_at">>;

async function mark(userId: string, item: InboxItem, patch: InboxPatch, errorMsg: string): Promise<boolean> {
  const res = await runMutation<InboxItem[]>({
    key: `inbox_items:${userId}`,
    optimistic: (list) => (list ?? []).map((i) => (i.id === item.id ? { ...i, ...patch } : i)),
    request: () => supabase.from("inbox_items").update(patch).eq("id", item.id).select("id"),
    offline: [edit(userId, "inbox_items", item.id, patch)],
    errorMsg,
  });
  return res.ok;
}

/** Shows the item in the inbox again, as it was. */
const putBack = ({ state, suggested_type, converted_task_id, processed_at }: InboxItem): InboxPatch => ({
  state,
  suggested_type,
  converted_task_id,
  processed_at,
});

const PUT_BACK_FAILED = "Couldn't put it back in the inbox";
const now = () => new Date().toISOString();

export async function inboxToTask(userId: string, item: InboxItem): Promise<boolean> {
  const { title, details } = textToTask({ title: "", body: item.body });
  const content = detailsToContent(details) as unknown as string | null;
  const task = await createTask(userId, content ? { title, content } : { title });
  if (!task) return false;
  const patch: InboxPatch = {
    state: "converted",
    suggested_type: "task",
    converted_task_id: task.id,
    processed_at: now(),
  };
  if (!(await mark(userId, item, patch, "The task was made, but this is still in the inbox"))) return false;
  toast.undo(
    "Made into a task",
    async () => {
      if (await deleteTask(userId, task)) await mark(userId, item, putBack(item), PUT_BACK_FAILED);
    },
    "task"
  );
  return true;
}

export async function inboxToNote(userId: string, item: InboxItem): Promise<boolean> {
  const note = await createNoteFromInbox(userId, item);
  if (!note) return false;
  const patch: InboxPatch = { state: "converted", suggested_type: "note", processed_at: now() };
  if (!(await mark(userId, item, patch, "The note was made, but this is still in the inbox"))) return false;
  toast.undo(
    "Kept as a note",
    async () => {
      if (await deleteNote(userId, note)) await mark(userId, item, putBack(item), PUT_BACK_FAILED);
    },
    "note"
  );
  return true;
}

export async function dismissInboxItem(userId: string, item: InboxItem): Promise<boolean> {
  const done = await mark(userId, item, { state: "dismissed", processed_at: now() }, "Couldn't delete it");
  if (done) toast.undo("Deleted", () => void mark(userId, item, putBack(item), PUT_BACK_FAILED));
  return done;
}

/** The AI made this item, so asking it again would change nothing. */
export function isAiSorted(item: Pick<InboxItem, "extracted_data">): boolean {
  return Boolean((item.extracted_data as { ai_processed?: boolean } | null)?.ai_processed);
}

/** Lets the AI turn one item into tasks and notes. False when it didn't work. */
export async function sortWithAi(userId: string, item: InboxItem, quiet = false): Promise<boolean> {
  try {
    const result = await requestAiParse({ text: item.body });
    if (!result.items.length) {
      if (!quiet) toast.info("The AI found nothing to do in that one.");
      return true;
    }
    const summary = await applyAiResult(userId, result, { source: "ai", sourceItemId: item.id });
    if (!quiet) (summary.failed ? toast.error : toast.success)(summarize(summary));
    return summary.failed === 0;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "The AI couldn't sort that.");
    return false;
  }
}
