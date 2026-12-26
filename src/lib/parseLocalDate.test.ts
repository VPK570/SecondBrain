import { expect, it } from "vitest";
import { parseLocalDate } from "./parseLocalDate";

it("uses local midnight, including on leap day", () => {
  expect(parseLocalDate("2026-01-02")).toEqual(new Date(2026, 0, 2));
  expect(parseLocalDate("2024-02-29")).toEqual(new Date(2024, 1, 29));
});

it("returns an invalid date for empty input", () => {
  expect(parseLocalDate("").getTime()).toBeNaN();
});
