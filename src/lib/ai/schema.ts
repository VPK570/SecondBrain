// Shared types + validation for /api/ai/parse. Pure: safe to unit-test and
// to import from client code (no SDK or secrets here).
import { timedDueDate } from "@/lib/calendarSlots";

export type AiItemType = "task" | "note" | "idea";
export type AiPriority = "low" | "medium" | "high";

export interface AiItem {
  type: AiItemType;
  title: string;
  /** Extra detail that didn't fit the title (may be empty). */
  details: string;
  /** "YYYY-MM-DD" (all-day) or full ISO timestamp (timed), or null. */
  due_date: string | null;
  priority: AiPriority | null;
  project_id: string | null;
  /** 0..1, model's confidence in this classification. */
  confidence: number;
}

export interface AiParseResult {
  transcript: string;
  items: AiItem[];
}

export interface AiParseRequest {
  text?: string;
  /** Base64 (no data: prefix). */
  audio?: string;
  mimeType?: string;
  /** Minutes to add to local time to get UTC, i.e. Date#getTimezoneOffset(). */
  tzOffsetMinutes?: number;
  /** Client local date-time "YYYY-MM-DDTHH:mm" so relative dates resolve locally. */
  localNow?: string;
}

export const MAX_TEXT_CHARS = 10_000;
// ~60 s of compressed voice is well under 1 MB; base64 adds a third. Vercel's
// body limit is 4.5 MB, so cap below that.
export const MAX_AUDIO_BASE64_CHARS = 4_000_000;
export const ALLOWED_AUDIO_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/aac",
  "audio/x-m4a",
];
export const AUTO_ACCEPT_CONFIDENCE = 0.8;

/** JSON Schema given to the model (responseJsonSchema). */
export const RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    transcript: {
      type: "string",
      description: "Verbatim transcript of the audio, or the input text unchanged.",
    },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["task", "note", "idea"] },
          title: { type: "string", description: "Short imperative title, max 120 chars." },
          details: { type: "string", description: "Extra context, or empty string." },
          due_local: {
            type: ["string", "null"],
            description: "Local due date 'YYYY-MM-DD', or 'YYYY-MM-DDTHH:mm' if a time was said. null if none.",
          },
          priority: { type: ["string", "null"], enum: ["low", "medium", "high", null] },
          project_id: { type: ["string", "null"], description: "id from the provided project list, or null." },
          confidence: { type: "number", minimum: 0, maximum: 1 },
        },
        required: ["type", "title", "details", "due_local", "priority", "project_id", "confidence"],
      },
    },
  },
  required: ["transcript", "items"],
} as const;

export type ValidationError = { error: string; status: number };

/** Validate the request body. Returns an error or the cleaned request. */
export function validateRequest(body: unknown): ValidationError | Required<Pick<AiParseRequest, "tzOffsetMinutes">> & AiParseRequest {
  if (!body || typeof body !== "object") return { error: "Body must be a JSON object", status: 400 };
  const b = body as Record<string, unknown>;
  const text = typeof b.text === "string" ? b.text.trim() : undefined;
  const audio = typeof b.audio === "string" ? b.audio : undefined;
  const mimeType = typeof b.mimeType === "string" ? b.mimeType.split(";")[0].trim().toLowerCase() : undefined;

  if (!text && !audio) return { error: "Provide text or audio", status: 400 };
  if (text && text.length > MAX_TEXT_CHARS) return { error: `Text is over ${MAX_TEXT_CHARS} characters`, status: 413 };
  if (audio) {
    if (audio.length > MAX_AUDIO_BASE64_CHARS) return { error: "Recording is too long (max ~60 seconds)", status: 413 };
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) return { error: "Audio must be base64", status: 400 };
    if (!mimeType || !ALLOWED_AUDIO_TYPES.includes(mimeType)) {
      return { error: `Unsupported audio type ${mimeType ?? "(none)"}`, status: 415 };
    }
  }

  const tz = typeof b.tzOffsetMinutes === "number" && Number.isFinite(b.tzOffsetMinutes) ? b.tzOffsetMinutes : 0;
  const tzOffsetMinutes = Math.max(-840, Math.min(840, Math.round(tz)));
  const localNow =
    typeof b.localNow === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(b.localNow) ? b.localNow.slice(0, 16) : undefined;

  return { text, audio, mimeType, tzOffsetMinutes, localNow };
}

/** Local "YYYY-MM-DDTHH:mm" now, from a UTC instant and offset. */
export function localNowString(now: Date, tzOffsetMinutes: number) {
  return new Date(now.getTime() - tzOffsetMinutes * 60_000).toISOString().slice(0, 16);
}

/** Convert the model's local due value to what tasks.due_date stores. */
export function toDueDate(dueLocal: unknown, tzOffsetMinutes: number): string | null {
  if (typeof dueLocal !== "string") return null;
  const v = dueLocal.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (dateOnly) return isRealDate(v) ? v : null;
  const timed = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!timed || !isRealDate(v.slice(0, 10))) return null;
  const [, y, m, d, hh, mm] = timed.map(Number);
  if (hh > 23 || mm > 59) return null;
  const utcMs = Date.UTC(y, m - 1, d, hh, mm) + tzOffsetMinutes * 60_000;
  return timedDueDate(utcMs);
}

export function isRealDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export interface NormalizeOptions {
  projectIds: string[];
  tzOffsetMinutes: number;
}

export const asObject = (raw: unknown) => (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
export const asPriority = (raw: unknown): AiPriority | null => (raw === "low" || raw === "medium" || raw === "high" ? raw : null);
/** What isn't a number counts as not sure at all. */
export const asConfidence = (raw: unknown) => (typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0);
export const asText = (raw: unknown, max: number) => (typeof raw === "string" ? raw.trim().slice(0, max) : "");

/** One item the model made, or null without a title. */
export function normalizeItem(raw: unknown, opts: NormalizeOptions): AiItem | null {
  const i = asObject(raw);
  const title = asText(i.title, 200);
  if (!title) return null;
  const type: AiItemType = i.type === "note" || i.type === "idea" ? i.type : "task";
  return {
    type,
    title,
    details: asText(i.details, 2000),
    due_date: type === "task" ? toDueDate(i.due_local, opts.tzOffsetMinutes) : null,
    priority: type === "task" ? asPriority(i.priority) : null,
    project_id: typeof i.project_id === "string" && opts.projectIds.includes(i.project_id) ? i.project_id : null,
    confidence: asConfidence(i.confidence),
  };
}

export const MAX_ITEMS = 25;

/** Defensive normalisation of the model output; never trust it blindly. */
export function normalizeModelOutput(raw: unknown, opts: NormalizeOptions & { fallbackTranscript?: string }): AiParseResult {
  const r = asObject(raw);
  const transcript = asText(r.transcript, Infinity) || (opts.fallbackTranscript ?? "");
  const list = Array.isArray(r.items) ? r.items : [];
  const items = list
    .slice(0, MAX_ITEMS)
    .map((item) => normalizeItem(item, opts))
    .filter((item): item is AiItem => item !== null);
  return { transcript, items };
}
