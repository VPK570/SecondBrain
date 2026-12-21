import { describe, expect, it } from "vitest";
import { localNowString, normalizeModelOutput, toDueDate, validateRequest, MAX_TEXT_CHARS } from "./schema";

describe("validateRequest", () => {
  it("requires text or audio", () => {
    expect(validateRequest({})).toMatchObject({ status: 400 });
    expect(validateRequest(null)).toMatchObject({ status: 400 });
    expect(validateRequest({ text: "   " })).toMatchObject({ status: 400 });
  });
  it("rejects oversized text", () => {
    expect(validateRequest({ text: "a".repeat(MAX_TEXT_CHARS + 1) })).toMatchObject({ status: 413 });
  });
  it("checks audio encoding and mime type", () => {
    expect(validateRequest({ audio: "not base64!", mimeType: "audio/webm" })).toMatchObject({ status: 400 });
    expect(validateRequest({ audio: "AAAA", mimeType: "video/mp4" })).toMatchObject({ status: 415 });
    expect(validateRequest({ audio: "AAAA" })).toMatchObject({ status: 415 });
    const ok = validateRequest({ audio: "AAAA", mimeType: "audio/webm;codecs=opus" });
    expect(ok).toMatchObject({ audio: "AAAA", mimeType: "audio/webm" });
  });
  it("clamps timezone and validates localNow", () => {
    expect(validateRequest({ text: "x", tzOffsetMinutes: 99999 })).toMatchObject({ tzOffsetMinutes: 840 });
    expect(validateRequest({ text: "x", localNow: "garbage" })).toMatchObject({ localNow: undefined });
    expect(validateRequest({ text: "x", localNow: "2025-12-17T09:30:00" })).toMatchObject({ localNow: "2025-12-17T09:30" });
  });
});

describe("toDueDate", () => {
  it("passes through valid all-day dates", () => {
    expect(toDueDate("2025-12-18", 0)).toBe("2025-12-18");
  });
  it("rejects impossible dates and junk", () => {
    expect(toDueDate("2025-02-30", 0)).toBeNull();
    expect(toDueDate("tomorrow", 0)).toBeNull();
    expect(toDueDate(null, 0)).toBeNull();
    expect(toDueDate("2025-12-18T25:00", 0)).toBeNull();
  });
  it("converts local timed values to UTC using the offset", () => {
    // IST is UTC+5:30 → getTimezoneOffset() = -330
    expect(toDueDate("2025-12-18T17:00", -330)).toBe("2025-12-18T11:30:00.000Z");
    // PST is UTC-8 → offset 480
    expect(toDueDate("2025-12-18T17:00", 480)).toBe("2025-12-19T01:00:00.000Z");
  });
});

describe("localNowString", () => {
  it("renders local wall time", () => {
    expect(localNowString(new Date("2025-12-17T10:00:00Z"), -330)).toBe("2025-12-17T15:30");
  });
});

describe("normalizeModelOutput", () => {
  const opts = { projectIds: ["p1"], tzOffsetMinutes: 0, fallbackTranscript: "orig" };

  it("cleans and clamps fields", () => {
    const out = normalizeModelOutput(
      {
        transcript: "  hi ",
        items: [
          { type: "task", title: " Call mom ", details: "", due_local: "2025-12-18", priority: "high", project_id: "p1", confidence: 1.4 },
          { type: "weird", title: "Thing", due_local: "bad", priority: "urgent", project_id: "zzz", confidence: "x" },
          { type: "note", title: "", confidence: 1 },
          { type: "note", title: "Idea about X", due_local: "2025-12-18", priority: "high", confidence: 0.5 },
        ],
      },
      opts
    );
    expect(out.transcript).toBe("hi");
    expect(out.items).toHaveLength(3);
    expect(out.items[0]).toEqual({
      type: "task", title: "Call mom", details: "", due_date: "2025-12-18", priority: "high", project_id: "p1", confidence: 1,
    });
    expect(out.items[1]).toMatchObject({ type: "task", due_date: null, priority: null, project_id: null, confidence: 0 });
    // Notes never carry due dates or priority.
    expect(out.items[2]).toMatchObject({ type: "note", due_date: null, priority: null });
  });

  it("survives garbage", () => {
    expect(normalizeModelOutput("nope", opts)).toEqual({ transcript: "orig", items: [] });
    expect(normalizeModelOutput({ items: "x" }, opts)).toEqual({ transcript: "orig", items: [] });
  });
});
