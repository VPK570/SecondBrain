"use client";

import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { toast } from "@/lib/toast";
import type { CalendarEvent } from "@/lib/schedule";

export interface EventsResponse {
  connected: boolean;
  revoked?: boolean;
  events: CalendarEvent[];
}

let revokedToastShown = false;

async function fetchEvents(url: string): Promise<EventsResponse> {
  const res = await apiFetch(url);
  if (!res.ok) throw new Error(`calendar events ${res.status}`);
  const body = (await res.json()) as EventsResponse;
  if (body.revoked && !revokedToastShown) {
    revokedToastShown = true;
    toast.error("Google Calendar access was removed. Reconnect it in Settings.");
  }
  return body;
}

/** Events for the local day `day` ("YYYY-MM-DD") through `days` days later. */
export function useCalendarEvents(day: string, days = 1) {
  const [y, m, d] = day.split("-").map(Number);
  const from = new Date(y, m - 1, d).toISOString();
  const to = new Date(y, m - 1, d + days).toISOString();
  const url = `/api/google-calendar/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const { data, error, isLoading } = useSWR<EventsResponse>(`calendarEvents:${url}`, () => fetchEvents(url), {
    // The app turns this on, but here it would show one day's events under another.
    keepPreviousData: false,
    refreshInterval: 5 * 60 * 1000,
    revalidateOnFocus: true,
    dedupingInterval: 60 * 1000,
    shouldRetryOnError: false,
  });
  return {
    connected: data?.connected ?? false,
    events: data?.events ?? [],
    failed: !!error,
    isLoading,
  };
}
