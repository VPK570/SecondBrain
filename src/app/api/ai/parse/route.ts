import { NextResponse, type NextRequest } from "next/server";
import { describeDbError } from "@/lib/dbError";
import { createClient } from "@/lib/supabase/server";
import { parseWithGemini } from "@/lib/ai/gemini";
import { localNowString, validateRequest } from "@/lib/ai/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT ?? 50);

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const input = validateRequest(body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: input.status });

  const { data: used, error: quotaError } = await supabase.rpc("consume_ai_quota", { p_limit: DAILY_LIMIT });
  if (quotaError) {
    return NextResponse.json({ error: `Usage check failed: ${describeDbError(quotaError)}` }, { status: 500 });
  }
  if (used === -1) {
    return NextResponse.json({ error: `Daily AI limit of ${DAILY_LIMIT} reached. Try again tomorrow.` }, { status: 429 });
  }

  const { data: projects } = await supabase
    .from("projects")
    .select("id, title")
    .eq("user_id", user.id)
    .neq("status", "archived")
    .limit(100);

  try {
    const result = await parseWithGemini({
      text: input.text,
      audio: input.audio,
      mimeType: input.mimeType,
      tzOffsetMinutes: input.tzOffsetMinutes,
      localNow: input.localNow ?? localNowString(new Date(), input.tzOffsetMinutes),
      projects: projects ?? [],
    });
    return NextResponse.json({ ...result, usage: { used, limit: DAILY_LIMIT } });
  } catch (e) {
    const message = e instanceof Error ? e.message : "AI request failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
