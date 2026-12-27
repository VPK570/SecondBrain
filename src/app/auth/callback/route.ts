import { callbackProblem, exchangeProblem } from "@/app/(auth)/login/problems";
import { safeNextPath } from "@/lib/safeNextPath";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), origin);

  let problem = callbackProblem(searchParams);
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    problem = exchangeProblem(error);
  }

  return NextResponse.redirect(`${origin}/login?error=${problem}`);
}
