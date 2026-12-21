import { describe, expect, it } from "vitest";
import { buildShareBody } from "./shareBody";

describe("buildShareBody", () => {
  it("joins title, text and url", () => {
    expect(buildShareBody({ title: "A", text: "B", url: "https://x.y" })).toBe("A\nB\nhttps://x.y");
  });
  it("drops a url already inside text", () => {
    expect(buildShareBody({ title: "Post", text: "Look https://x.y", url: "https://x.y" })).toBe("Post\nLook https://x.y");
  });
  it("drops duplicates and blanks", () => {
    expect(buildShareBody({ title: "Same", text: "Same", url: "  " })).toBe("Same");
  });
  it("replaces an earlier part contained in a later one", () => {
    expect(buildShareBody({ title: "https://x.y", text: "read https://x.y" })).toBe("read https://x.y");
  });
  it("returns empty string for nothing", () => {
    expect(buildShareBody({})).toBe("");
  });
});
