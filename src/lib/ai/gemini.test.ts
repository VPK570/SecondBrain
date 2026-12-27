// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { assistWithGemini, buildPrompt, parseWithGemini } from "./gemini";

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

// Uses Google's real library with a pretend network: it once changed its default
// API version, and every AI feature broke while the tests stayed green.
describe("asking Google", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const says = (json: unknown) => reply({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(json) }] } }] });

  function google(...answers: Response[]) {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetch = vi.fn(async (..._call: [input: string | URL | Request, init?: RequestInit]) => answers.shift()!);
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }
  const context = { lines: [], projectLines: [], left: 0, canEvent: false, refs: {}, projectIds: {} };
  const ask = () => assistWithGemini({ text: "buy milk and call mom", localNow: "2026-12-30T16:22", context });

  it("uses the API version that knows the -latest models", async () => {
    const fetch = google(says({ kind: "save" }));
    expect(await ask()).toEqual({ kind: "save" });
    const [input, init] = fetch.mock.calls[0];
    expect(String(input instanceof Request ? input.url : input)).toContain("/v1beta/models/gemini-flash-latest:generateContent");
    const body = JSON.parse(String(init?.body));
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema.properties.items).toBeDefined();
    // Newer models ignore it, and Google says the next ones may refuse it.
    expect(body.generationConfig.temperature).toBeUndefined();
  });

  it("tries once more when Google is busy, but not when the request is wrong", async () => {
    const busy = google(reply({ error: { code: 503 } }, 503), says({ kind: "answer" }));
    expect(await ask()).toEqual({ kind: "answer" });
    expect(busy).toHaveBeenCalledTimes(2);

    const wrong = google(reply({ error: { code: 404 } }, 404));
    await expect(ask()).rejects.toMatchObject({ status: 404 });
    expect(wrong).toHaveBeenCalledTimes(1);
  }, 15_000);

  it("gives back each thing that was said", async () => {
    const item = { type: "task", details: "", due_local: null, priority: null, project_id: null, confidence: 0.9 };
    google(says({ transcript: "buy milk and call mom", items: [{ ...item, title: "Buy milk" }, { ...item, title: "Call mom" }] }));
    const heard = await parseWithGemini({ audio: "AAAA", mimeType: "audio/webm", localNow: "2026-12-30T16:22", tzOffsetMinutes: -330, projects: [] });
    expect(heard.items.map(({ title }) => title)).toEqual(["Buy milk", "Call mom"]);
  });
});
