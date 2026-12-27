import type { BrowserContext, Route } from "@playwright/test";
import { FakeDb, type Row } from "./db";
import { CALENDARS, NOW, sampleEvents, sampleTables, USER } from "./sample";

/** ".test" can never be a real address, so nothing can slip through to a real project. */
export const SUPABASE_URL = "https://fake.supabase.test";
export const SUPABASE_KEY = "not-a-real-key";
const SESSION_COOKIE = "sb-fake-auth-token";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
};

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const EXPIRES_AT = Date.parse("2036-01-01T00:00:00Z") / 1000;

function session() {
  const claims = { sub: USER.id, role: "authenticated", email: USER.email, exp: EXPIRES_AT };
  return {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.${encode("signature")}`,
    refresh_token: "refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: EXPIRES_AT,
    user: USER,
  };
}

/** What the app talks to in the tests: Supabase, and the website's own /api. */
export class FakeServer {
  readonly db = new FakeDb(sampleTables(), () => new Date(Date.parse(NOW)).toISOString());
  events: Row[] = sampleEvents();
  /** Requests that nothing here answers. A test fails if there are any. */
  readonly unknown: string[] = [];
  /** No connection: nothing answers any more. */
  isOffline = false;

  async attach(context: BrowserContext, site: string) {
    // Playwright asks the newest route first, so this one only gets what is left.
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(site) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      this.unknown.push(url);
      return route.abort();
    });
    await context.route(`${site}/api/**`, (route) => this.api(route));
    await context.route(`${SUPABASE_URL}/**`, (route) => this.supabase(route));
    await context.routeWebSocket(/fake\.supabase\.test/, (socket) => {
      socket.onMessage((message) => socket.send(this.realtime(String(message))));
    });
  }

  async signIn(context: BrowserContext, site: string) {
    await context.addCookies([{ name: SESSION_COOKIE, value: `base64-${encode(session())}`, url: site, sameSite: "Lax" }]);
  }

  private supabase(route: Route) {
    if (this.isOffline) return route.abort("internetdisconnected");
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    if (url.pathname.startsWith("/auth/v1/")) {
      const what = url.pathname.slice("/auth/v1/".length);
      if (what === "user") return route.fulfill({ json: USER, headers: CORS });
      if (what === "token") return route.fulfill({ json: session(), headers: CORS });
      if (what === "logout") return route.fulfill({ status: 204, headers: CORS });
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const answer = this.db.handle({ method: request.method(), url, headers: request.headers(), body: request.postDataJSON() });
      return route.fulfill({
        status: answer.status,
        headers: { ...CORS, ...answer.headers, "content-type": "application/json" },
        body: answer.body === null || request.method() === "HEAD" ? "" : JSON.stringify(answer.body),
      });
    }
    this.unknown.push(`${request.method()} ${request.url()}`);
    return route.fulfill({ status: 404, headers: CORS, json: {} });
  }

  private api(route: Route) {
    if (this.isOffline) return route.abort("internetdisconnected");
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const path = url.pathname.slice("/api/".length);
    if (path === "google-calendar/events") return route.fulfill({ json: this.calendar(method, url, request.postDataJSON()) });
    if (path === "google-calendar/calendars") return route.fulfill({ json: { calendars: CALENDARS } });
    if (path === "google-calendar/sync") return route.fulfill({ json: { action: "updated", eventId: null } });
    this.unknown.push(`${method} ${url.pathname}`);
    return route.fulfill({ status: 404, json: { error: "unknown" } });
  }

  private calendar(method: string, url: URL, body: Row | null) {
    if (method === "POST") {
      const made = { id: `event-${this.events.length + 1}`, htmlLink: null, location: null, ...body };
      this.events.push(made);
      return { event: made };
    }
    if (method === "PATCH") {
      const { id, moveTo, ...fields } = body as Row;
      const known = this.events.find((event) => event.id === id);
      return { event: Object.assign(known ?? {}, fields, moveTo ? { calendarId: moveTo } : {}) };
    }
    if (method === "DELETE") {
      this.events = this.events.filter((event) => event.id !== url.searchParams.get("id"));
      return { ok: true };
    }
    const [from, to] = ["from", "to"].map((name) => Date.parse(url.searchParams.get(name) ?? ""));
    const events = this.events.filter((event) => Date.parse(String(event.start)) < to && Date.parse(String(event.end)) > from);
    return { connected: true, events, calendars: CALENDARS };
  }

  /** Says yes to every subscription. Nothing is ever announced. Messages are lists or objects, depending on the client. */
  private realtime(message: string): string {
    const parsed = JSON.parse(message);
    const isList = Array.isArray(parsed);
    const [joinRef, ref, topic, , payload] = isList ? parsed : [parsed.join_ref, parsed.ref, parsed.topic, parsed.event, parsed.payload];
    const bindings: Row[] = payload?.config?.postgres_changes ?? [];
    const answer = { status: "ok", response: { postgres_changes: bindings.map((binding, i) => ({ id: i + 1, ...binding })) } };
    return JSON.stringify(
      isList ? [joinRef, ref, topic, "phx_reply", answer] : { join_ref: joinRef, ref, topic, event: "phx_reply", payload: answer }
    );
  }
}
