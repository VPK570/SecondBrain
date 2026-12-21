import { google, calendar_v3 } from "googleapis";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeEvent, type CalendarEvent } from "@/lib/schedule";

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

/**
 * Events between `from` and `to` (ISO) on each calendar id, normalized.
 * Throws CalendarRevokedError (after clearing the token) when access is gone.
 */
export async function listEvents(
  userId: string,
  calendar: calendar_v3.Calendar,
  calendarIds: string[],
  from: string,
  to: string
): Promise<CalendarEvent[]> {
  try {
    const pages = await Promise.all(
      calendarIds.map(async (calendarId) => {
        const res = await calendar.events.list({
          calendarId,
          timeMin: from,
          timeMax: to,
          singleEvents: true,
          orderBy: "startTime",
          maxResults: 250,
        });
        return (res.data.items ?? [])
          .map((raw) => normalizeEvent(raw, calendarId))
          .filter((e): e is CalendarEvent => e !== null);
      })
    );
    return pages.reduce<CalendarEvent[]>((all, page) => all.concat(page), []);
  } catch (e) {
    if (isInvalidGrant(e)) {
      await markCalendarRevoked(userId);
      throw new CalendarRevokedError();
    }
    throw e;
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
