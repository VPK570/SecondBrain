import { NextResponse, type NextRequest } from "next/server";
import { getOAuth2Client, OAUTH_STATE_COOKIE, saveRefreshToken } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

function redirectTo(request: NextRequest, path: string) {
  const res = NextResponse.redirect(new URL(path, request.url));
  res.cookies.delete({ name: OAUTH_STATE_COOKIE, path: "/api/google-calendar" });
  return res;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    const cancelled = request.nextUrl.searchParams.get("error") === "access_denied";
    return redirectTo(request, `/settings?error=${cancelled ? "access_denied" : "missing_code"}`);
  }

  const state = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!state || !expected || state !== expected) {
    return redirectTo(request, "/settings?error=invalid_state");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirectTo(request, "/login");

  let refreshToken: string | null | undefined;
  try {
    const { tokens } = await getOAuth2Client().getToken(code);
    refreshToken = tokens.refresh_token;
  } catch {
    return redirectTo(request, "/settings?error=token_exchange_failed");
  }
  if (!refreshToken) return redirectTo(request, "/settings?error=no_refresh_token");

  try {
    await saveRefreshToken(user.id, refreshToken);
  } catch {
    return redirectTo(request, "/settings?error=db_save_failed");
  }

  const { error } = await supabase.from("user_settings").upsert(
    { user_id: user.id, google_calendar_connected: true, updated_at: new Date().toISOString() },
    { onConflict: "user_id" }
  );
  if (error) return redirectTo(request, "/settings?error=db_save_failed");

  return redirectTo(request, "/settings?connected=true");
}
