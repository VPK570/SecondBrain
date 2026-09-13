import { NextResponse, type NextRequest } from "next/server";
import { getOAuth2Client } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/settings?error=missing_code", request.url));
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const oauth2 = getOAuth2Client();
  const { tokens } = await oauth2.getToken(code);

  if (!tokens.refresh_token) {
    return NextResponse.redirect(new URL("/settings?error=no_refresh_token", request.url));
  }

  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      google_calendar_refresh_token: tokens.refresh_token,
      google_calendar_connected: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return NextResponse.redirect(new URL("/settings?error=db_save_failed", request.url));
  }

  return NextResponse.redirect(new URL("/settings?connected=true", request.url));
}
