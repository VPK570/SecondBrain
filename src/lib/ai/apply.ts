"use client";

import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { createNote } from "@/lib/notes";
import { quietly } from "@/lib/smart/quietly";
import { createTask } from "@/lib/taskActions";
import { AUTO_ACCEPT_CONFIDENCE, type AiItem, type AiParseResult } from "./schema";

const supabase = createClient();

export interface ApplySummary {
  tasks: number;
  unsure: number;
  notes: number;
  failed: number;
}

/** BlockNote partial blocks for plain text details. */
export function detailsToContent(details: string) {
  if (!details) return null;
  return details.split(/\n+/).map((line) => ({ type: "paragraph", content: line }));
}

/** Notes have no type of their own, so an idea says so in its title. */
export function noteFields({ type, title, details }: Pick<AiItem, "title" | "details"> & { type: string }) {
  return { title: type === "idea" && title && !/^idea\b/i.test(title) ? `Idea: ${title}` : title, body: details };
}

/** Where an AI item goes: task, review pile, or note. Pure, for testing. */
export function routeItem(item: AiItem): "task" | "unsure" | "note" {
  if (item.type !== "task") return "note";
  return item.confidence >= AUTO_ACCEPT_CONFIDENCE ? "task" : "unsure";
}

export function summarize(s: ApplySummary) {
  const parts: string[] = [];
  if (s.tasks) parts.push(`${s.tasks} task${s.tasks > 1 ? "s" : ""} added`);
  if (s.unsure) parts.push(`${s.unsure} to review`);
  if (s.notes) parts.push(`${s.notes} note${s.notes > 1 ? "s" : ""} saved`);
  if (s.failed) parts.push(`${s.failed} failed`);
  return parts.join(" · ") || "Nothing to add";
}

/**
 * Apply a parse result:
 * - tasks with confidence ≥ 0.8 → created as normal tasks
 * - less certain tasks → created with is_unsure (shown on /review)
 * - notes and ideas → notes, or the inbox when that doesn't work
 * If `sourceItemId` is given, that inbox item is marked converted afterwards.
 */
export async function applyAiResult(
  userId: string,
  result: AiParseResult,
  opts: { source: "voice" | "ai"; sourceItemId?: string }
): Promise<ApplySummary> {
  const summary: ApplySummary = { tasks: 0, unsure: 0, notes: 0, failed: 0 };
  let firstTaskId: string | null = null;

  for (const item of result.items) {
    const route = routeItem(item);
    if (route === "note") {
      const { value: note } = await quietly(() => createNote(userId, noteFields(item)), { errors: true });
      if (note) {
        summary.notes++;
        continue;
      }
      const res = await runMutation({
        request: () =>
          supabase
            .from("inbox_items")
            .insert({
              user_id: userId,
              body: item.details ? `${item.title}\n${item.details}` : item.title,
              source: opts.source,
              state: "inbox",
              suggested_type: item.type,
              extracted_data: { ai: item, transcript: result.transcript, ai_processed: true },
            })
            .select("id"),
        revalidateKeys: [`inbox_items:${userId}`],
        errorMsg: "Couldn't save note",
      });
      if (res.ok) summary.notes++;
      else summary.failed++;
      continue;
    }

    const created = await createTask(userId, {
      title: item.title,
      due_date: item.due_date,
      priority: item.priority ?? undefined,
      project_id: item.project_id,
      content: detailsToContent(item.details) as unknown as string | null,
      is_unsure: route === "unsure",
    });
    if (!created) {
      summary.failed++;
      continue;
    }
    firstTaskId ??= created.id;
    if (route === "unsure") summary.unsure++;
    else summary.tasks++;
  }

  if (opts.sourceItemId && summary.failed === 0) {
    const sourceId = opts.sourceItemId;
    await runMutation({
      request: () =>
        supabase
          .from("inbox_items")
          .update({ state: "converted", processed_at: new Date().toISOString(), converted_task_id: firstTaskId })
          .eq("id", sourceId)
          .select("id"),
      revalidateKeys: [`inbox_items:${userId}`],
      errorMsg: "Items created, but the original inbox item wasn't cleared",
    });
  }

  return summary;
}
