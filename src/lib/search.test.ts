import { describe, expect, it } from "vitest";
import { escapeLike, fold, matchesAll, matchRank, rankDocs, recentDocs, type SearchDoc } from "./search";

const doc = (title: string, more: Partial<SearchDoc> = {}): SearchDoc => ({ type: "task", id: title, title, ...more });
const titles = (docs: SearchDoc[]) => docs.map((d) => d.title);

describe("matchRank", () => {
  it("puts the exact title before the start of a word, and that before the middle of one", () => {
    expect(matchRank("gym", "Gym")).toBe(0);
    expect(matchRank("gym", "Pack gym bag")).toBe(1);
    expect(matchRank("ym", "Gym")).toBe(2);
  });

  it("puts the title before the rest of the text", () => {
    expect(matchRank("graph", "Interview prep", "Two graph problems a day")).toBe(3);
    expect(matchRank("raph", "Interview prep", "Two graph problems a day")).toBe(4);
  });

  it("finds words that are apart, after the same words together", () => {
    expect(matchRank("call mom", "Call mom tonight")).toBe(1);
    expect(matchRank("mom call", "Call mom tonight")).toBe(1.5);
    expect(matchRank("mom flowers", "Call mom", "ask about flowers")).toBe(3.5);
    expect(matchRank("call dad", "Call mom")).toBeNull();
  });

  it("ignores capitals, accents and extra spaces", () => {
    expect(matchRank("  RESUME ", "résumé")).toBe(0);
    expect(matchRank("café  menu", "Cafe menu")).toBe(0);
  });

  it("knows where words start in other scripts", () => {
    expect(matchRank("दवा", "मां की दवा")).toBe(1);
    expect(matchRank("ße", "Straße")).toBe(2);
    expect(matchRank("plan", "“Plan” for exams")).toBe(1);
  });

  it("matches nothing for an empty search", () => {
    expect(matchRank("   ", "Gym")).toBeNull();
  });
});

describe("rankDocs", () => {
  it("sorts by match, then open before finished, then newest", () => {
    const docs = [
      doc("Regym", { at: "2026-12-27" }),
      doc("Gym shoes", { at: "2026-12-01" }),
      doc("Gym bag", { at: "2026-12-20" }),
      doc("Gym done", { at: "2026-12-26", done: true }),
      doc("Gym", { at: "2025-01-01", done: true }),
      doc("Laundry"),
    ];
    expect(titles(rankDocs(docs, "gym"))).toEqual(["Gym", "Gym bag", "Gym shoes", "Gym done", "Regym"]);
    expect(rankDocs(docs, "gym", 2)).toHaveLength(2);
  });

  it("treats %, _ and * as plain characters", () => {
    expect(titles(rankDocs([doc("100% done"), doc("1000 steps")], "100%"))).toEqual(["100% done"]);
    expect(rankDocs([doc("anything")], "*")).toEqual([]);
  });
});

describe("recentDocs", () => {
  it("leaves out finished things and those without a date", () => {
    const docs = [
      doc("old", { at: "2026-01-01" }),
      doc("new", { at: "2026-12-01" }),
      doc("done", { at: "2026-12-02", done: true }),
      doc("undated"),
    ];
    expect(titles(recentDocs(docs))).toEqual(["new", "old"]);
  });
});

it("matchesAll wants every word, anywhere", () => {
  expect(matchesAll("os lecture", "Lecture 4", "Operating systems (OS)")).toBe(true);
  expect(matchesAll("os lecture 5", "Lecture 4", "OS")).toBe(false);
  expect(matchesAll("", "x")).toBe(true);
});

it("escapeLike makes wildcards plain", () => {
  expect(escapeLike("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  expect(fold("Ünï")).toBe("uni");
});
