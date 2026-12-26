import { expect, it, vi } from "vitest";
import { daysUntil } from "./smartRevision";

it("counts partial days and handles missing dates", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    expect(daysUntil("2026-01-03T12:00:00Z")).toBe(2);
    expect(daysUntil("2026-01-01T12:01:00Z")).toBe(1);
    expect(daysUntil("2025-12-31T12:00:00Z")).toBe(-1);
    expect(daysUntil(null)).toBeNull();
    expect(daysUntil("")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
