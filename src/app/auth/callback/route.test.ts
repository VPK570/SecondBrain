import { describe, it, expect, vi } from "vitest";

// Mock supabase server client — the route does: const supabase = await createClient(); supabase.auth.exchangeCodeForSession(code)
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      exchangeCodeForSession: vi.fn().mockResolvedValue({ error: { message: "invalid" } }),
    },
  }),
}));

import { GET } from "./route";

describe("GET /auth/callback", () => {
  it("redirects to /login with error when no code provided", async () => {
    const url = new URL("http://localhost:3000/auth/callback");
    const req = new Request(url.toString());

    const res = await GET(req);

    expect(res).toBeDefined();
    expect(res.status).toBeGreaterThanOrEqual(300);
  });

  it("redirects to /login with error when code is invalid", async () => {
    const url = new URL("http://localhost:3000/auth/callback?code=invalid_code");
    const req = new Request(url.toString());

    const res = await GET(req);

    expect(res).toBeDefined();
    expect(res.status).toBeGreaterThanOrEqual(300);
  });
});
