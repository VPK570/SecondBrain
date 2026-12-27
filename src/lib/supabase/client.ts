import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Pages are built as static files, where nothing is loaded. Building must not
  // need the keys (pull requests from forks don't have them); running does.
  if (typeof window === "undefined") {
    return createBrowserClient(url || "http://localhost", key || "missing-key");
  }
  return createBrowserClient(url!, key!);
}
