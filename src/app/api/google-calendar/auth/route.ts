import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getOAuth2Client, missingCalendarKey, OAUTH_STATE_COOKIE } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

// calendar.events: read/write events on every calendar (task sync + Schedule).
// calendar.calendarlist.readonly: names of calendars, for the Settings picker.
const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
];

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    // The Android app sends people here in a browser where they may never have signed in.
    return NextResponse.redirect(new URL("/login?next=/api/google-calendar/auth", request.url));
  }

  const missing = missingCalendarKey();
  if (missing) return NextResponse.redirect(new URL(`/settings?error=${missing}`, request.url));

  // CSRF protection: callback must echo this random state back.
  const state = randomBytes(24).toString("hex");
  const oauth2 = getOAuth2Client();

  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
    include_granted_scopes: true,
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
