import { describe, it, expect } from "vitest";
import { POST } from "./route";

describe("POST /api/brain-dump", () => {
  it("returns 200 with echoed body", async () => {
    const body = { text: "I need to buy groceries" };
    const req = new Request("http://localhost:3000/api/brain-dump", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.message).toBe("Brain dump endpoint");
    expect(json.data).toEqual(body);
  });

  it("returns 200 with empty body", async () => {
    const req = new Request("http://localhost:3000/api/brain-dump", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data).toEqual({});
  });
});
