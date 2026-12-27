import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { detailsToContent, noteFields, routeItem, summarize } from "./apply";
import type { AiItem } from "./schema";

const item = (over: Partial<AiItem>): AiItem => ({
  type: "task", title: "x", details: "", due_date: null, priority: null, project_id: null, confidence: 0.9, ...over,
});

describe("routeItem", () => {
  it("routes by type and confidence", () => {
    expect(routeItem(item({ confidence: 0.8 }))).toBe("task");
    expect(routeItem(item({ confidence: 0.79 }))).toBe("unsure");
    expect(routeItem(item({ type: "note", confidence: 0.1 }))).toBe("note");
    expect(routeItem(item({ type: "idea" }))).toBe("note");
  });
});

describe("detailsToContent", () => {
  it("makes one paragraph per line", () => {
    expect(detailsToContent("a\n\nb")).toEqual([
      { type: "paragraph", content: "a" },
      { type: "paragraph", content: "b" },
    ]);
    expect(detailsToContent("")).toBeNull();
  });
});

describe("summarize", () => {
  it("builds a short message", () => {
    expect(summarize({ tasks: 2, unsure: 1, notes: 1, failed: 0 })).toBe("2 tasks added · 1 to review · 1 note saved");
    expect(summarize({ tasks: 0, unsure: 0, notes: 0, failed: 0 })).toBe("Nothing to add");
  });
});

describe("noteFields", () => {
  it("marks an idea in its title, once", () => {
    expect(noteFields({ type: "idea", title: "Campus map app", details: "for freshers" })).toEqual({ title: "Idea: Campus map app", body: "for freshers" });
    expect(noteFields({ type: "idea", title: "Idea for the fest", details: "" }).title).toBe("Idea for the fest");
    expect(noteFields({ type: "note", title: "Wifi", details: "banana42" })).toEqual({ title: "Wifi", body: "banana42" });
  });
});
