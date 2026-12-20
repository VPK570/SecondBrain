import { describe, expect, it } from "vitest";
import { buildPrompt } from "./gemini";

describe("buildPrompt", () => {
  it("includes date, weekday and projects", () => {
    const p = buildPrompt({ localNow: "2025-12-17T10:00", projects: [{ id: "p1", title: "School" }] }, false);
    expect(p).toContain("2025-12-17T10:00");
    expect(p).toContain("Wednesday");
    expect(p).toContain("- p1: School");
    expect(p).toContain("Copy it unchanged");
  });
  it("asks for transcription when audio is present", () => {
    expect(buildPrompt({ localNow: "2025-12-17T10:00", projects: [] }, true)).toContain("transcribe it verbatim");
  });
});
