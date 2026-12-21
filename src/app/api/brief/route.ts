import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateBrief } from "@/lib/brief/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT ?? 50);

/** POST /api/brief { day: "YYYY-MM-DD", tzOffsetMinutes, regenerate? } */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { day?: unknown; tzOffsetMinutes?: unknown; regenerate?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const day = typeof body.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
  const tz = Number(body.tzOffsetMinutes);
  if (!day || !Number.isInteger(tz) || Math.abs(tz) > 14 * 60) {
    return NextResponse.json({ error: "day and tzOffsetMinutes are required" }, { status: 400 });
  }

  try {
    const result = await getOrCreateBrief(supabase, user.id, day, tz, {
      regenerate: body.regenerate === true,
      consumeQuota: async () => {
        const { data, error } = await supabase.rpc("consume_ai_quota", { p_limit: DAILY_LIMIT });
        if (error) throw new Error(`Usage check failed: ${error.message}`);
        return data !== -1;
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Brief failed" }, { status: 500 });
  }
}
