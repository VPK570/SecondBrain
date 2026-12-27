// @vitest-environment node
// (happy-dom drops the Origin and Cookie headers, as a browser does.)
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, middleware } from "./middleware";

const SITE = "https://brain.example";
const APP = "https://localhost";
const SESSION = "sb-abcd-auth-token.0=x";

function visit(path: string, opts: { method?: string; headers?: Record<string, string> } = {}) {
  return middleware(new NextRequest(`${SITE}${path}`, opts));
}
const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("pages", () => {
  it("lets signed-out visitors reach sign-in", () => {
    expect(passes(visit("/login"))).toBe(true);
    expect(passes(visit("/auth/callback?code=x"))).toBe(true);
  });

  it("sends signed-out visitors to /login", () => {
    ["/", "/tasks", "/project?id=1"].forEach((path) => {
      expect(visit(path).headers.get("location"), path).toBe(`${SITE}/login`);
    });
  });

  it("lets visitors with a session cookie in", () => {
    expect(passes(visit("/", { headers: { cookie: SESSION } }))).toBe(true);
    expect(passes(visit("/", { headers: { cookie: "sb-abcd-auth-token=x" } }))).toBe(true);
  });

  it("does not take a half-finished sign-in for a session", () => {
    expect(visit("/", { headers: { cookie: "sb-abcd-auth-token-code-verifier=x" } }).headers.get("location")).toBe(`${SITE}/login`);
  });

  it("never sends anyone away from /login, so an expired cookie can't cause a loop", () => {
    expect(passes(visit("/login", { headers: { cookie: SESSION } }))).toBe(true);
  });

  it("keeps old project links working", () => {
    expect(visit("/projects/abc-1", { headers: { cookie: SESSION } }).headers.get("location")).toBe(`${SITE}/project?id=abc-1`);
    expect(passes(visit("/projects", { headers: { cookie: SESSION } }))).toBe(true);
    expect(visit("/analytics", { headers: { cookie: SESSION } }).headers.get("location")).toBe(`${SITE}/done`);
  });
});

describe("API", () => {
  it("never redirects to /login", () => {
    const res = visit("/api/export");
    expect(passes(res)).toBe(true);
    expect(res.headers.get("location")).toBeNull();
  });

  it("answers the Android app's preflight", () => {
    const res = visit("/api/brief", {
      method: "OPTIONS",
      headers: { origin: APP, "access-control-request-method": "GET", "access-control-request-headers": "authorization" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
    expect(res.headers.get("access-control-allow-headers")).toMatch(/authorization/i);
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("lets the Android app read answers, without cookies", () => {
    const res = visit("/api/brief", { headers: { origin: APP } });
    expect(passes(res)).toBe(true);
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
    expect(res.headers.get("vary")).toMatch(/origin/i);
  });

  it.each(["https://evil.com", "http://localhost", "https://localhost:3000", "https://localhost.evil.com", "null"])("gives %s nothing", (origin) => {
    const get = visit("/api/brief", { headers: { origin } });
    const preflight = visit("/api/brief", { method: "OPTIONS", headers: { origin, "access-control-request-method": "GET" } });
    expect(get.headers.get("access-control-allow-origin")).toBeNull();
    expect(preflight.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("adds no CORS headers to pages", () => {
    expect(visit("/login", { headers: { origin: APP } }).headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("matcher", () => {
  const matches = (path: string) => config.matcher.some((m) => new RegExp(`^${m}$`).test(path));
  it("skips files and the push timer, and covers pages and the API", () => {
    ["/_next/static/a.js", "/manifest.json", "/sw.js", "/icons/icon.svg", "/api/push/tick"].forEach((p) => expect(matches(p), p).toBe(false));
    ["/", "/tasks", "/api/export", "/api/push/subscribe"].forEach((p) => expect(matches(p), p).toBe(true));
  });
});
