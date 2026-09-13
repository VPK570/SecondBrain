import { google, calendar_v3 } from "googleapis";
import { createClient } from "@/lib/supabase/server";

const OAuth2 = google.auth.OAuth2;

export function getOAuth2Client() {
  return new OAuth2(
    process.env.GOOGLE_CALENDAR_CLIENT_ID,
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET,
    process.env.GOOGLE_CALENDAR_REDIRECT_URI
  );
}

export async function getCalendarClient(userId: string): Promise<calendar_v3.Calendar | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_settings")
    .select("google_calendar_refresh_token")
    .eq("user_id", userId)
    .single();

  if (!data?.google_calendar_refresh_token) return null;

  const oauth2 = getOAuth2Client();
  oauth2.setCredentials({ refresh_token: data.google_calendar_refresh_token });

  return google.calendar({ version: "v3", auth: oauth2 });
}

