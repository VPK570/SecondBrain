import { expect, it } from "vitest";
import { getPriorityColor } from "./priorityColors";

it("distinguishes the three supported priorities", () => {
  expect(new Set(["high", "medium", "low"].map(getPriorityColor)).size).toBe(3);
});

it("falls back to low for empty or unknown priorities", () => {
  expect(getPriorityColor("")).toBe(getPriorityColor("low"));
  expect(getPriorityColor("urgent")).toBe(getPriorityColor("low"));
});
