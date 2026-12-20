import { google, calendar_v3 } from "googleapis";
import { createAdminClient } from "@/lib/supabase/admin";

const OAuth2 = google.auth.OAuth2;

export const OAUTH_STATE_COOKIE = "gcal_oauth_state";

export function getOAuth2Client() {
  return new OAuth2(
    process.env.GOOGLE_CALENDAR_CLIENT_ID,
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET,
    process.env.GOOGLE_CALENDAR_REDIRECT_URI
  );
}

// Refresh tokens live in `user_secrets`, which only the service role can read.
export async function getRefreshToken(userId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("user_secrets")
    .select("google_calendar_refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to read calendar token: ${error.message}`);
  return data?.google_calendar_refresh_token ?? null;
}

export async function saveRefreshToken(userId: string, token: string | null) {
  const admin = createAdminClient();
  const { error } = await admin.from("user_secrets").upsert(
    {
      user_id: userId,
      google_calendar_refresh_token: token,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) throw new Error(`Failed to save calendar token: ${error.message}`);
}

export async function getCalendarClient(userId: string): Promise<calendar_v3.Calendar | null> {
  const token = await getRefreshToken(userId);
  if (!token) return null;

  const oauth2 = getOAuth2Client();
  oauth2.setCredentials({ refresh_token: token });

  return google.calendar({ version: "v3", auth: oauth2 });
}
