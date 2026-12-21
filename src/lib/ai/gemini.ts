import { GoogleGenAI } from "@google/genai";
import { RESPONSE_JSON_SCHEMA, normalizeModelOutput, type AiParseResult } from "./schema";

// Server-only: reads GEMINI_API_KEY. Never import from client components.

// "gemini-flash-latest" tracks Google's current Flash model. Pin a specific
// model id with GEMINI_MODEL if you want behaviour to stay fixed.
const DEFAULT_MODEL = "gemini-flash-latest";

export function geminiModel() {
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

export function geminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");
  return new GoogleGenAI({ apiKey });
}

export interface ParseInput {
  text?: string;
  audio?: string;
  mimeType?: string;
  localNow: string;
  tzOffsetMinutes: number;
  projects: { id: string; title: string }[];
}

export function buildPrompt(input: Pick<ParseInput, "localNow" | "projects">, hasAudio: boolean) {
  const projectList = input.projects.length
    ? input.projects.map((p) => `- ${p.id}: ${p.title}`).join("\n")
    : "(none)";
  return `You turn a person's quick brain dump into structured items for their personal task manager.

Current local date-time: ${input.localNow} (weekday: ${weekday(input.localNow)}).

Their projects (id: title):
${projectList}

${hasAudio ? "The input is a voice recording. First transcribe it verbatim into `transcript`." : "The input is text. Copy it unchanged into `transcript`."}

Then split it into separate items:
- type "task": something to do. "note": information to keep. "idea": a possibility to explore later.
- title: short and imperative for tasks ("Email Sam the report"), max 120 chars, same language as the input.
- details: anything useful that didn't fit the title, else "".
- due_local: resolve relative dates ("tomorrow", "next Friday", "in 2 weeks") against the current local date-time. Use 'YYYY-MM-DD', or 'YYYY-MM-DDTHH:mm' only if a time of day was stated. null if no date was given. Never invent a date.
- priority: only if urgency is clearly expressed ("urgent", "asap", "important"), else null.
- project_id: an id from the list only when the item clearly belongs to that project, else null.
- confidence: 0..1, how sure you are about the type, title and date. Use below 0.8 when the meaning is ambiguous, the audio was unclear, or you guessed.
Do not add items that weren't in the input. Ignore filler words.`;
}

function weekday(localNow: string) {
  const d = new Date(`${localNow.slice(0, 10)}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

export async function parseWithGemini(input: ParseInput): Promise<AiParseResult> {
  const ai = geminiClient();

  const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [
    { text: buildPrompt(input, Boolean(input.audio)) },
  ];
  if (input.audio && input.mimeType) parts.push({ inlineData: { mimeType: input.mimeType, data: input.audio } });
  if (input.text) parts.push({ text: `Input:\n"""\n${input.text}\n"""` });

  const response = await ai.models.generateContent({
    model: geminiModel(),
    contents: [{ role: "user", parts }],
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: RESPONSE_JSON_SCHEMA,
      temperature: 0.2,
    },
  });

  let raw: unknown = null;
  try {
    raw = JSON.parse(response.text ?? "null");
  } catch {
    throw new Error("The AI returned malformed output");
  }
  return normalizeModelOutput(raw, {
    projectIds: input.projects.map((p) => p.id),
    tzOffsetMinutes: input.tzOffsetMinutes,
    fallbackTranscript: input.text,
  });
}
