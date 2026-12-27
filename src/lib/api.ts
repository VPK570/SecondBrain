"use client";

import { isNative } from "@/lib/native";
import { createClient } from "@/lib/supabase/client";

/**
 * `fetch` for our own server. The website calls itself. The Android app holds
 * only the screens, so there it calls the website and proves who is asking.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  // Anything else, such as "//example.com", could send the sign-in token elsewhere.
  if (!path.startsWith("/api/")) throw new Error(`apiFetch only calls /api/ paths, not ${path}`);
  if (!isNative()) return fetch(path, init);

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  if (!site) throw new Error("NEXT_PUBLIC_SITE_URL is not set, so the app can't reach the server.");
  const { data } = await createClient().auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(`${site}${path}`, { ...init, headers, credentials: "omit" });
}
