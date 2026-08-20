import { describe, it, expect } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("merges two classes", () => {
    expect(cn("foo", "bar")).toBe("foo bar");
  });

  it("passes identical classes through (clsx concatenates, tailwind-merge deduplicates on conflict)", () => {
    expect(cn("foo", "foo")).toBe("foo foo");
  });

  it("handles tailwind-merge conflicts", () => {
    expect(cn("px-4", "px-8")).toBe("px-8");
  });

  it("handles empty inputs", () => {
    expect(cn()).toBe("");
  });

  it("handles falsy values", () => {
    expect(cn("foo", false, undefined, null)).toBe("foo");
  });
});
