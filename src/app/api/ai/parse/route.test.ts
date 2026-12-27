import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  user: { id: "u1" } as { id: string } | null,
  quota: 1 as number,
  quotaError: null as { message: string } | null,
};

const parseWithGemini = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: async () => ({ data: state.quota, error: state.quotaError }),
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        neq: () => q,
        limit: async () => ({ data: [{ id: "p1", title: "School" }] }),
      };
      return q;
    },
  }),
}));

vi.mock("@/lib/ai/gemini", () => ({ parseWithGemini: (...a: unknown[]) => parseWithGemini(...a) }));

import { POST } from "./route";

function req(body: unknown) {
  return new Request("http://localhost/api/ai/parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0];
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  state.user = { id: "u1" };
  state.quota = 1;
  state.quotaError = null;
  parseWithGemini.mockReset();
  parseWithGemini.mockResolvedValue({ transcript: "t", items: [] });
});

describe("POST /api/ai/parse", () => {
  it("rejects anonymous users", async () => {
    state.user = null;
    expect((await POST(req({ text: "x" }))).status).toBe(401);
  });

  it("rejects bad JSON and empty input", async () => {
    expect((await POST(req("{nope"))).status).toBe(400);
    expect((await POST(req({}))).status).toBe(400);
  });

  it("returns 429 when the daily quota is used up", async () => {
    state.quota = -1;
    const res = await POST(req({ text: "x" }));
    expect(res.status).toBe(429);
    expect(parseWithGemini).not.toHaveBeenCalled();
  });

  it("passes projects and timezone to the model and returns its result", async () => {
    const res = await POST(req({ text: "call mom tomorrow", tzOffsetMinutes: -330, localNow: "2025-12-17T10:00" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ transcript: "t", items: [], usage: { used: 1 } });
    expect(parseWithGemini).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "call mom tomorrow",
        tzOffsetMinutes: -330,
        localNow: "2025-12-17T10:00",
        projects: [{ id: "p1", title: "School" }],
      })
    );
  });

  it("says when there is no AI, without using quota", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await POST(req({ text: "x" }))).status).toBe(503);
    expect(parseWithGemini).not.toHaveBeenCalled();
  });

  it("maps model failures to 502 and keeps the details to itself", async () => {
    parseWithGemini.mockRejectedValue(new Error("key AIza123 is over its limit"));
    const res = await POST(req({ text: "x" }));
    expect(res.status).toBe(502);
    expect((await res.json()).error).not.toContain("AIza123");
  });
});
