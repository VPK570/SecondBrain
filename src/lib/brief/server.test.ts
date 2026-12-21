import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const generateContent = vi.fn();
vi.mock("@/lib/ai/gemini", () => ({
  geminiModel: () => "test-model",
  geminiClient: () => ({ models: { generateContent } }),
}));
vi.mock("@/lib/google-calendar", () => ({
  getCalendarClient: async () => null,
  listEvents: async () => [],
}));

import { getOrCreateBrief } from "./server";

interface FakeState {
  stored: { content: unknown; created_at: string; updated_at: string } | null;
  upserts: unknown[];
}

/** Minimal chainable stand-in for the Supabase query builder. */
function fakeDb(state: FakeState): SupabaseClient {
  const result = (table: string) => {
    if (table === "daily_briefs") return { data: state.stored, error: null };
    if (table === "inbox_items") return { data: null, count: 2, error: null };
    if (table === "tasks") {
      return { data: [{ id: "1", title: "Pay rent", status: "todo", priority: "high", due_date: "2026-03-01" }], error: null };
    }
    return { data: [], error: null };
  };
  return {
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "neq", "limit"]) q[m] = () => q;
      q.maybeSingle = async () => result(table);
      q.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result(table)).then(resolve);
      q.upsert = async (row: unknown) => {
        state.upserts.push(row);
        return { error: null };
      };
      return q;
    },
  } as unknown as SupabaseClient;
}

let state: FakeState;
const allow = async () => true;
const deny = async () => false;

beforeEach(() => {
  state = { stored: null, upserts: [] };
  generateContent.mockReset();
  process.env.GEMINI_API_KEY = "test";
});

describe("getOrCreateBrief", () => {
  it("returns the stored brief without calling AI", async () => {
    state.stored = { content: { lines: ["saved"], top3: [] }, created_at: "c", updated_at: "u" };
    const r = await getOrCreateBrief(fakeDb(state), "u1", "2026-03-10", 0, { consumeQuota: allow });
    expect(r).toMatchObject({ source: "ai", brief: { lines: ["saved"] }, createdAt: "u" });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("generates and stores an AI brief", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({ lines: ["Rent is overdue."], top3: ["Pay rent"] }) });
    const r = await getOrCreateBrief(fakeDb(state), "u1", "2026-03-10", 0, { consumeQuota: allow });
    expect(r.source).toBe("ai");
    expect(r.brief.top3).toEqual(["Pay rent"]);
    expect(state.upserts).toHaveLength(1);
  });

  it("regenerates even when one is stored", async () => {
    state.stored = { content: { lines: ["old"], top3: [] }, created_at: "c", updated_at: "u" };
    generateContent.mockResolvedValue({ text: JSON.stringify({ lines: ["new"], top3: [] }) });
    const r = await getOrCreateBrief(fakeDb(state), "u1", "2026-03-10", 0, { regenerate: true, consumeQuota: allow });
    expect(r.brief.lines).toEqual(["new"]);
  });

  it("falls back without storing when over quota or the AI fails", async () => {
    const quota = await getOrCreateBrief(fakeDb(state), "u1", "2026-03-10", 0, { consumeQuota: deny });
    expect(quota).toMatchObject({ source: "fallback", reason: "quota" });
    expect(generateContent).not.toHaveBeenCalled();

    generateContent.mockRejectedValue(new Error("boom"));
    const failed = await getOrCreateBrief(fakeDb(state), "u1", "2026-03-10", 0, { consumeQuota: allow });
    expect(failed).toMatchObject({ source: "fallback", reason: "ai_failed" });
    expect(failed.brief.lines[0]).toContain("Pay rent");
    expect(state.upserts).toHaveLength(0);
  });
});
