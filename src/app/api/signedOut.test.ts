// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

// Middleware no longer turns signed-out callers away from /api, so each route has to.
const touched = vi.hoisted(() => ({ from: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    from: touched.from,
    rpc: touched.from,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: touched.admin }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }) }));

import { OAUTH_STATE_COOKIE } from "@/lib/google-calendar";

/** Opened as pages during Google sign-in, so they send people to /login instead. */
const REDIRECTS = ["google-calendar/auth", "google-calendar/callback"];
/** Called by the database's timer, with its own secret. */
const OWN_SECRET = ["push/tick"];

type Handlers = Record<string, (req: Request) => Promise<Response>>;
const files = import.meta.glob<Handlers>("./**/route.ts");
const routes = Object.keys(files).map((file) => file.slice(2, -"/route.ts".length));

describe("signed-out API calls", () => {
  it("finds the routes", () => expect(routes.length).toBeGreaterThan(10));

  it.each(routes.filter((r) => OWN_SECRET.indexOf(r) === -1))("%s", async (route) => {
    const handlers = await files[`./${route}/route.ts`]();
    const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((m) => handlers[m]);
    expect(methods.length).toBeGreaterThan(0);
    for (const method of methods) {
      const body = method === "GET" ? undefined : "{}";
      // A matching Google state, so the callback gets as far as asking who is signed in.
      const headers = { cookie: `${OAUTH_STATE_COOKIE}=y` };
      const res = await handlers[method](new NextRequest(`https://brain.example/api/${route}?code=x&state=y`, { method, body, headers }));
      if (REDIRECTS.indexOf(route) !== -1) expect(res.headers.get("location")).toMatch(/^https:\/\/brain\.example\/login/);
      else expect(res.status, `${method} ${route}`).toBe(401);
    }
    expect(touched.from).not.toHaveBeenCalled();
    expect(touched.admin).not.toHaveBeenCalled();
    // Loading Google's library alone takes seconds on a slow machine.
  }, 60_000);
});
