import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: {} as Record<string, string>, cookies: [] as { name: string; value: string }[] }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(request.headers),
  cookies: async () => ({ getAll: () => request.cookies, set: () => {} }),
}));

import { bearerToken, createClient } from "./server";

const calls: { url: string; auth: string | null }[] = [];

beforeEach(() => {
  calls.length = 0;
  request.headers = {};
  request.cookies = [];
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcd.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") });
    const body = String(url).includes("/auth/v1/user") ? { id: "u1", aud: "authenticated" } : [];
    return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
  });
  return () => vi.unstubAllGlobals();
});

describe("bearerToken", () => {
  it("reads only a well-formed bearer header", () => {
    expect(bearerToken("Bearer abc.def")).toBe("abc.def");
    expect(bearerToken("bearer abc")).toBe("abc");
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken("Bearer ")).toBeNull();
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken("Bearer a b")).toBeNull();
  });
});

describe("createClient", () => {
  it("checks a bearer token with Supabase and queries under it", async () => {
    request.headers = { authorization: "Bearer phone-token" };
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    expect(data.user?.id).toBe("u1");
    await supabase.from("tasks").select("id");
    expect(calls.map((c) => c.auth)).toEqual(["Bearer phone-token", "Bearer phone-token"]);
    expect(calls[0].url).toContain("/auth/v1/user");
    expect(calls[1].url).toContain("/rest/v1/tasks");
  });

  it("has no user without a token or a cookie, and doesn't ask Supabase", async () => {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    expect(data.user).toBeNull();
    expect(calls).toEqual([]);
  });

  it("still signs in with the website's cookie", async () => {
    const session = {
      access_token: "cookie-token",
      refresh_token: "r",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "u1" },
    };
    request.cookies = [{ name: "sb-abcd-auth-token", value: JSON.stringify(session) }];
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    expect(data.user?.id).toBe("u1");
    expect(calls[0].auth).toBe("Bearer cookie-token");
  });
});
