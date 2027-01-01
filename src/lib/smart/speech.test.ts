import { describe, expect, it } from "vitest";
import { context } from "./fixtures";
import { changedMind, withoutFillers } from "./speech";
import type { SavePlan, UnclearPlan } from "./types";
import { splitPlan, understand } from "./understand";

const ctx = context();
const titles = (text: string) => (understand(text, ctx) as SavePlan).things.map(({ title }) => title);

describe("withoutFillers", () => {
  it.each([
    ["umm call mom tomorrow", "call mom tomorrow"],
    ["Umm, call mom", "call mom"],
    ["call uh mom uhh tomorrow", "call mom tomorrow"],
    ["buy milk and uhh... call mom", "buy milk and call mom"],
    ["call mom, um, tomorrow", "call mom, tomorrow"],
    ["um uh erm hmm buy milk", "buy milk"],
    ["buy milk umm", "buy milk"],
    // Words that only look like one.
    ["buy an umbrella for the summer", "buy an umbrella for the summer"],
    ["Arzt um 5", "Arzt um 5"],
    ["call Uma", "call Uma"],
    ["umm", "umm"],
    ["one\ntwo", "one\ntwo"],
  ])("%s", (text, rest) => expect(withoutFillers(text)).toBe(rest));
});

describe("changedMind", () => {
  it.each([
    "call mom at 5 no wait make it 6",
    "call mom at 5 no 6",
    "email sir at 9 no 10 tomorrow morning",
    "call mom at 5 pm sorry 6 pm",
    "finish the assignment by wednesday oh wait no thursday",
    "meet Sam on monday no tuesday",
    "buy milk actually bread",
    "buy milk, actually, bread",
    "go to the gym at 6 sorry i mean 7",
    "buy a cake and call the shop scratch that",
    "call mom at 5 make it 6",
    "book a cab never mind",
    "and the gym i dont need that",
  ])("%s", (text) => expect(changedMind(text)).toBe(true));

  it.each([
    "call mom at 5",
    "pay rent for flat no 6",
    "check bill no 4521 tomorrow",
    "wait for the plumber",
    "i actually need to call mom",
    "say sorry to Riya at 5",
    "make it to the airport by 6",
    "don't forget to call mom",
    "there is no school on monday",
    "buy milk not bread",
    "no sugar until friday",
  ])("%s takes nothing back", (text) => expect(changedMind(text)).toBe(false));
});

describe("talking like people do", () => {
  it("keeps the umms out of titles", () => {
    expect(titles("umm call mom tomorrow")).toEqual(["Call mom"]);
    expect(titles("remind me to uhh buy milk")).toEqual(["Buy milk"]);
    expect(titles("umm hey tikk can you remind me to call dad")).toEqual(["Call dad"]);
    expect(understand("buy milk and uhh call mom", ctx)).toMatchObject({ kind: "unclear", askAi: true });
  });

  it.each(["call mom at 5 no wait 6", "remind me to uh buy milk no actually bread", "task: call mom at 5 no 6", "move gym to 6 no wait 7", "finish the maths sheet no wait the essay"])(
    "leaves “%s” to the AI",
    (text) => expect(understand(text, ctx)).toMatchObject({ kind: "unclear", askAi: true, title: "You changed your mind halfway" })
  );

  it("keeps a note as it was said", () => {
    expect(understand("note: Riya said at 5 no wait 6", ctx)).toMatchObject({ kind: "save", things: [{ type: "note" }] });
  });

  it("doesn't offer to save a question", () => {
    expect((understand("what do i have tomorrow no wait friday", ctx) as UnclearPlan).question).toBe(true);
  });

  it("never splits it by itself, because the parts would be wrong", () => {
    expect(splitPlan("umm tomorrow go to the bank and then call mom at 5 no wait make it 6 and uhh buy milk actually not milk buy bread", ctx)).toBeNull();
    expect(splitPlan("umm go to the bank and uhh call mom at 6", ctx)!.things.map(({ title }) => title)).toEqual(["Go to the bank", "Call mom"]);
  });
});
