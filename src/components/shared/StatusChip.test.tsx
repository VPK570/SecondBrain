import { describe, it, expect } from "vitest";
import { StatusChip } from "./StatusChip";

describe("StatusChip", () => {
  it("renders for active status", () => {
    const chip = StatusChip({ status: "active" });
    expect(chip).toBeDefined();
  });

  it("renders for done status", () => {
    const chip = StatusChip({ status: "done" });
    expect(chip).toBeDefined();
  });

  it("renders for unsure status", () => {
    const chip = StatusChip({ status: "unsure" });
    expect(chip).toBeDefined();
  });

  it("renders for in_progress status", () => {
    const chip = StatusChip({ status: "in_progress" });
    expect(chip).toBeDefined();
  });

  it("renders for todo status", () => {
    const chip = StatusChip({ status: "todo" });
    expect(chip).toBeDefined();
  });

  it("renders for archived status", () => {
    const chip = StatusChip({ status: "archived" });
    expect(chip).toBeDefined();
  });
});
