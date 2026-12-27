import { google, calendar_v3 } from "googleapis";
import { createAdminClient } from "@/lib/supabase/admin";

const OAuth2 = google.auth.OAuth2;

export const OAUTH_STATE_COOKIE = "gcal_oauth_state";

/** A key as it was meant: copying one often brings a space or a line break along. */
const env = (name: string) => process.env[name]?.trim() || undefined;

/** What connecting needs, by the code Settings shows a message for. */
const NEEDED = {
  missing_client_id: "GOOGLE_CALENDAR_CLIENT_ID",
  missing_client_secret: "GOOGLE_CALENDAR_CLIENT_SECRET",
  missing_redirect_uri: "GOOGLE_CALENDAR_REDIRECT_URI",
  missing_service_key: "SUPABASE_SERVICE_ROLE_KEY",
};

/** The first key that is missing or empty. Without this, people end up on an error page of Google's. */
export function missingCalendarKey(): keyof typeof NEEDED | null {
  const codes = Object.keys(NEEDED) as (keyof typeof NEEDED)[];
  return codes.find((code) => !env(NEEDED[code])) ?? null;
}

export function getOAuth2Client() {
  return new OAuth2({
    clientId: env(NEEDED.missing_client_id),
    clientSecret: env(NEEDED.missing_client_secret),
    redirectUri: env(NEEDED.missing_redirect_uri),
  });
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

/** Google returns invalid_grant once the user revokes access or the token expires. */
export function isInvalidGrant(e: unknown): boolean {
  const err = e as { message?: string; response?: { data?: { error?: string } } } | null;
  return err?.response?.data?.error === "invalid_grant" || !!err?.message?.includes("invalid_grant");
}

/** Forget a dead connection so the UI offers "Connect" again. */
export async function markCalendarRevoked(userId: string) {
  const admin = createAdminClient();
  await saveRefreshToken(userId, null);
  const { error } = await admin
    .from("user_settings")
    .update({ google_calendar_connected: false })
    .eq("user_id", userId);
  if (error) throw new Error(`Failed to mark calendar disconnected: ${error.message}`);
}

export class CalendarRevokedError extends Error {
  constructor() {
    super("calendar_revoked");
  }
}

export async function listCalendars(userId: string, calendar: calendar_v3.Calendar) {
  try {
    const res = await calendar.calendarList.list({ minAccessRole: "reader", maxResults: 100 });
    return (res.data.items ?? [])
      .filter((c) => !!c.id)
      .map((c) => ({ id: c.id as string, name: c.summaryOverride || c.summary || c.id!, primary: !!c.primary }));
  } catch (e) {
    if (isInvalidGrant(e)) {
      await markCalendarRevoked(userId);
      throw new CalendarRevokedError();
    }
    throw e;
  }
}
