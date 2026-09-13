import { NextResponse } from "next/server";
import { getOAuth2Client } from "@/lib/google-calendar";

const SCOPES = ["https://www.googleapis.com/auth/calendar.events"];

export async function GET() {
  const oauth2 = getOAuth2Client();

  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
  });

  return NextResponse.redirect(url);
}
