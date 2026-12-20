import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getOAuth2Client, OAUTH_STATE_COOKIE } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

const SCOPES = ["https://www.googleapis.com/auth/calendar.events"];

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // CSRF protection: callback must echo this random state back.
  const state = randomBytes(24).toString("hex");
  const oauth2 = getOAuth2Client();

  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
    state,
  });

  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/google-calendar",
    maxAge: 600,
  });
  return res;
}
