import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession } }),
}));

import { GET } from "./route";

const SITE = "https://brain.example";
async function land(query: string) {
  const res = await GET(new Request(`${SITE}/auth/callback${query}`));
  expect(res.status).toBeGreaterThanOrEqual(300);
  expect(res.status).toBeLessThan(400);
  return res.headers.get("location");
}
const withNext = (next: string) => land(`?code=ok&next=${encodeURIComponent(next)}`);

beforeEach(() => {
  exchangeCodeForSession.mockReset();
  exchangeCodeForSession.mockResolvedValue({ error: null });
});

describe("GET /auth/callback", () => {
  it("goes back to /login with an error when there is no code", async () => {
    expect(await land("")).toBe(`${SITE}/login?error=auth_failed`);
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("goes back to /login with an error when the code is invalid", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "invalid" } });
    expect(await land("?code=bad&next=/tasks")).toBe(`${SITE}/login?error=auth_failed`);
  });

  it("says what went wrong, but never repeats text from the address", async () => {
    expect(await land("?error=access_denied&error_code=otp_expired&error_description=Call+me")).toBe(`${SITE}/login?error=link_expired`);
    expect(await land("?error=access_denied")).toBe(`${SITE}/login?error=cancelled`);
    exchangeCodeForSession.mockResolvedValue({ error: { message: "both auth code and code verifier should be non-empty" } });
    expect(await land("?code=ok")).toBe(`${SITE}/login?error=other_browser`);
  });

  it("goes home, or to the page that was asked for", async () => {
    expect(await land("?code=ok")).toBe(`${SITE}/`);
    expect(await withNext("/tasks")).toBe(`${SITE}/tasks`);
    expect(await withNext("/project?id=1#notes")).toBe(`${SITE}/project?id=1#notes`);
  });

  it.each([
    "@evil.com",
    ".evil.com",
    ":80@evil.com",
    "//evil.com",
    "///evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/.//evil.com",
    "/x/..//evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "tasks",
  ])("never leaves the site for next=%j", async (next) => {
    expect(await withNext(next)).toBe(`${SITE}/`);
  });
});
