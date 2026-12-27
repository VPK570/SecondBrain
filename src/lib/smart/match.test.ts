import { describe, expect, it } from "vitest";
import { editDistance, pickThing } from "./match";
import type { ThingRef } from "./types";

const items = (...titles: string[]): ThingRef[] => titles.map((title) => ({ kind: "task", id: title, title }));

describe("pickThing", () => {
  it("needs every word", () => {
    expect(pickThing("gym membership", items("Gym"))).toEqual({ kind: "none" });
    expect(pickThing("the gym", items("Gym"))).toMatchObject({ kind: "one", whole: true });
    expect(pickThing("report", items("Physics lab report"))).toMatchObject({ kind: "one", whole: false });
  });
  it("forgives typos in longer words, but asks about short ones", () => {
    expect(pickThing("asignment two", items("Assignment two"))).toMatchObject({ kind: "one" });
    expect(pickThing("gmy", items("Gym"))).toMatchObject({ kind: "some" });
    expect(pickThing("text", items("Test"))).toEqual({ kind: "none" });
    expect(pickThing("chapter 4", items("Chapter 5"))).toEqual({ kind: "none" });
  });
  it("works in other alphabets", () => {
    expect(pickThing("दूध", items("दूध लाना", "Gym"))).toMatchObject({ kind: "one", item: { id: "दूध लाना" } });
  });
});

it("counts a swap as one slip", () => {
  expect(editDistance("mvoe", "move")).toBe(1);
  expect(editDistance("maths", "match")).toBe(2);
});
