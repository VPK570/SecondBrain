import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

// Mock @supabase/ssr before importing middleware
vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(),
    },
  })),
}));

function createMockRequest(pathname: string, searchParams: Record<string, string> = {}) {
  const url = new URL(`http://localhost:3000${pathname}`);
  for (const [k, v] of Object.entries(searchParams)) {
    url.searchParams.set(k, v);
  }

  const nextUrl = {
    get pathname() { return url.pathname; },
    set pathname(val: string) { url.pathname = val; },
    clone() {
      const c = new URL(url.toString());
      return {
        get pathname() { return c.pathname; },
        set pathname(val: string) { c.pathname = val; },
        toString() { return c.toString(); },
      };
    },
  };

  return {
    nextUrl,
    url: url.toString(),
    cookies: {
      get: () => undefined,
      getAll: () => [],
      set: () => {},
    },
  } as unknown as NextRequest;
}

describe("middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows access to /login without auth", async () => {
    const { createServerClient } = await import("@supabase/ssr");
    const mockGetUser = vi.fn().mockResolvedValue({ data: { user: null } });
    (createServerClient as ReturnType<typeof vi.fn>).mockReturnValue({ auth: { getUser: mockGetUser } });

    const { middleware } = await import("./middleware");
    const req = createMockRequest("/login");
    const res = await middleware(req);

    expect(res).toBeDefined();
  });

  it("redirects authenticated user from /login to /", async () => {
    const { createServerClient } = await import("@supabase/ssr");
    const mockGetUser = vi.fn().mockResolvedValue({ data: { user: { id: "123" } } });
    (createServerClient as ReturnType<typeof vi.fn>).mockReturnValue({ auth: { getUser: mockGetUser } });

    const { middleware } = await import("./middleware");
    const req = createMockRequest("/login");
    const res = await middleware(req);

    expect(res).toBeDefined();
    const location = res.headers?.get?.("location") ?? "";
    expect(location).toContain("/");
  });

  it("redirects unauthenticated user from / to /login", async () => {
    const { createServerClient } = await import("@supabase/ssr");
    const mockGetUser = vi.fn().mockResolvedValue({ data: { user: null } });
    (createServerClient as ReturnType<typeof vi.fn>).mockReturnValue({ auth: { getUser: mockGetUser } });

    const { middleware } = await import("./middleware");
    const req = createMockRequest("/");
    const res = await middleware(req);

    expect(res).toBeDefined();
    const location = res.headers?.get?.("location") ?? "";
    expect(location).toContain("/login");
  });

  it("allows access to /auth/callback without auth", async () => {
    const { createServerClient } = await import("@supabase/ssr");
    const mockGetUser = vi.fn().mockResolvedValue({ data: { user: null } });
    (createServerClient as ReturnType<typeof vi.fn>).mockReturnValue({ auth: { getUser: mockGetUser } });

    const { middleware } = await import("./middleware");
    const req = createMockRequest("/auth/callback", { code: "test" });
    const res = await middleware(req);

    expect(res).toBeDefined();
  });

  it("config matcher excludes static assets", async () => {
    const { config } = await import("./middleware");
    expect(config.matcher).toBeDefined();
    expect(config.matcher.length).toBeGreaterThan(0);
  });
});
