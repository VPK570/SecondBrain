// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) } }),
}));

import { GET } from "./route";

const open = async () => {
  const res = await GET(new Request("https://brain.example/api/google-calendar/auth"));
  return new URL(res.headers.get("location")!);
};

beforeEach(() => {
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "id-1");
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "secret-1");
  vi.stubEnv("GOOGLE_CALENDAR_REDIRECT_URI", "https://brain.example/api/google-calendar/callback");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-1");
});
afterEach(() => vi.unstubAllEnvs());

describe("connecting Google Calendar", () => {
  it("sends people to Google with our id and address", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", " id-1\n");
    const url = await open();
    expect(url.host).toBe("accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe("id-1");
    expect(url.searchParams.get("redirect_uri")).toBe("https://brain.example/api/google-calendar/callback");
    expect(url.href).not.toContain("secret-1");
  });

  it.each([
    ["GOOGLE_CALENDAR_CLIENT_ID", "missing_client_id"],
    ["GOOGLE_CALENDAR_CLIENT_SECRET", "missing_client_secret"],
    ["GOOGLE_CALENDAR_REDIRECT_URI", "missing_redirect_uri"],
    ["SUPABASE_SERVICE_ROLE_KEY", "missing_service_key"],
  ])("goes back to Settings when %s is empty", async (name, code) => {
    vi.stubEnv(name, "");
    const url = await open();
    expect(url.pathname + url.search).toBe(`/settings?error=${code}`);
  });
});
