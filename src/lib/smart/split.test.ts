import { describe, expect, it } from "vitest";
import { NOW } from "./fixtures";
import { splitThings } from "./split";

const split = (text: string) => splitThings(text, NOW);

describe("splitThings", () => {
  // Speech to text gives no commas and few capitals.
  it.each<[string, string[]]>([
    ["buy milk and call mom", ["buy milk", "call mom"]],
    ["buy milk call mom", ["buy milk call mom"]],
    ["submit the dbms assignment then call mom at 5 and also buy groceries", ["submit the dbms assignment", "call mom at 5", "buy groceries"]],
    ["remind me to pay the rent and email the professor", ["remind me to pay the rent", "email the professor"]],
    ["i need to finish the report by friday and i have to book a train ticket", ["i need to finish the report by friday", "i have to book a train ticket"]],
    ["dentist tomorrow at 5 and gym on friday at 7", ["dentist tomorrow at 5", "gym on friday at 7"]],
    ["Buy pens. Print the notes. Then meet Sam at 4.", ["Buy pens", "Print the notes", "meet Sam at 4."]],
    ["clean my room, wash clothes, and reply to Riya", ["clean my room", "wash clothes", "reply to Riya"]],
    ["pay the electricity bill\ncall the bank", ["pay the electricity bill", "call the bank"]],
    ["remind me to take medicine at 9 and drink water", ["remind me to take medicine at 9", "drink water"]],
    // Nothing joins the first two, but a day followed by something to do ends one thing.
    ["i have to study for the exam on monday finish the assignment tonight and pay the fee by the 5th", ["i have to study for the exam on monday", "finish the assignment tonight", "pay the fee by the 5th"]],
    ["finish the maths sheet and remind me to call dad", ["finish the maths sheet", "remind me to call dad"]],
    ["call the plumber at 5 p.m. and then don't forget to lock the gate", ["call the plumber at 5 p.m", "don't forget to lock the gate"]],
  ])("%s", (text, parts) => expect(split(text)).toEqual(parts));

  it.each([
    "buy milk and eggs",
    "buy milk, eggs, bread and butter",
    "read and review chapter 3",
    "call and email Sam",
    "gym on monday and wednesday",
    "gym on monday and wednesday at 6",
    "call mom at 5 and 6",
    "meeting with Sam and Riya tomorrow at 5",
    "essay about war and peace",
    "buy bread and water",
    "buy a notebook and book covers",
    "yoga on tuesdays and thursdays 6pm",
    "lunch with mom, dad and nana on sunday",
    "exam on tuesday, 9am",
    "call mom",
    "remind me tomorrow call mom",
    "i need to tomorrow submit the form",
    "tomorrow at 5 call mom",
    "on monday meet Sam",
    "remind me at 5 to call mom",
    "",
  ])("%s stays one thing", (text) => expect(split(text).length).toBeLessThanOrEqual(1));

  it("shares a day that was said first", () => {
    expect(split("tomorrow i have to submit the form and call mom at 5 and buy milk on friday")).toEqual([
      "i have to submit the form tomorrow",
      "call mom at 5 tomorrow",
      "buy milk on friday",
    ]);
    expect(split("tomorrow morning go to the bank and call mom at 5")).toEqual(["go to the bank tomorrow morning", "call mom at 5 tomorrow"]);
    // A time belongs to the thing it was said with.
    expect(split("tomorrow at 5 call mom and buy milk")).toEqual(["tomorrow at 5 call mom", "buy milk"]);
    expect(split("call mom tomorrow and buy milk")).toEqual(["call mom tomorrow", "buy milk"]);
  });
});
