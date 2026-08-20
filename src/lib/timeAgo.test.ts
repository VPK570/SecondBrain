import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { timeAgo } from "./timeAgo";

describe("timeAgo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns '0m ago' for very recent times", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-15T11:59:30Z")).toBe("0m ago");
  });

  it("returns '5m ago' for 5 minutes ago", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-15T11:55:00Z")).toBe("5m ago");
  });

  it("returns '59m ago' for 59 minutes ago", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-15T11:01:00Z")).toBe("59m ago");
  });

  it("returns '1h ago' for 1 hour ago", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-15T11:00:00Z")).toBe("1h ago");
  });

  it("returns '23h ago' for 23 hours ago", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-14T13:00:00Z")).toBe("23h ago");
  });

  it("returns '1d ago' for 1 day ago", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-14T12:00:00Z")).toBe("1d ago");
  });

  it("returns '5d ago' for 5 days ago", () => {
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    expect(timeAgo("2026-01-10T12:00:00Z")).toBe("5d ago");
  });
});
