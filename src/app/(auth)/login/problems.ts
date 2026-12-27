// What went wrong while signing in, in words. The website only ever shows texts from
// this file, because anyone can write what is in its address.

import { isNetworkError } from "@/lib/offline/queue";

/** The codes /auth/callback puts in the address. */
export type SignInProblem = "auth_failed" | "link_expired" | "cancelled" | "other_browser";

const TEXTS: Record<SignInProblem, string> = {
  auth_failed: "Sign-in didn't work. Please try again.",
  link_expired: "That link has expired or was already used. Ask for a new one.",
  cancelled: "Sign-in was cancelled.",
  other_browser: "Open the link in the same browser you asked for it in, or ask for a new one here.",
};

export const OFFLINE = "You're offline. Connect and try again.";

export function problemText(code: string): string {
  return Object.prototype.hasOwnProperty.call(TEXTS, code) ? TEXTS[code as SignInProblem] : TEXTS.auth_failed;
}

/** Turns what Supabase added to the callback address into one of our codes. */
export function callbackProblem(params: URLSearchParams): SignInProblem {
  const reason = `${params.get("error_code") ?? ""} ${params.get("error_description") ?? ""}`;
  // An expired link also says "access_denied", so look for this first.
  if (/expired/i.test(reason)) return "link_expired";
  return params.get("error") === "access_denied" ? "cancelled" : "auth_failed";
}

/** The code only works in the browser that asked for it, which kept the other half. */
export function exchangeProblem(error: { message: string }): SignInProblem {
  return /verifier/i.test(error.message) ? "other_browser" : "auth_failed";
}

export function sendProblem(error: { message: string; status?: number; code?: string }): string {
  if (isNetworkError(error.message)) return OFFLINE;
  if (error.status === 429 || /rate_limit/.test(error.code ?? "")) return "That's a lot of emails. Wait a minute, then try again.";
  if (/email.*invalid|invalid.*email/i.test(`${error.code ?? ""} ${error.message}`)) return "That doesn't look like an email address.";
  return "The email couldn't be sent. Please try again.";
}
