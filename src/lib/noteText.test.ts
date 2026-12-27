import { describe, expect, it } from "vitest";
import type { Note } from "./notes";
import type { OpenNote } from "./noteSaver";
import {
  filterNotes,
  findLinks,
  noteAsText,
  notePreview,
  noteTitle,
  shorten,
  sortNotes,
  splitNote,
  textToTask,
  withUnsaved,
} from "./noteText";

const note = (id: string, more: Partial<Note> = {}): Note => ({
  id,
  title: id,
  body: "",
  pinned: false,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  ...more,
});

describe("splitNote", () => {
  it("makes the first line the title", () => {
    expect(splitNote("Viva questions\r\n\r\n1. Page fault\r\n  2. Thrashing\n")).toEqual({
      title: "Viva questions",
      body: "1. Page fault\n  2. Thrashing",
    });
    expect(splitNote("  Wifi password is on the router ")).toEqual({ title: "Wifi password is on the router", body: "" });
  });

  it("keeps a long first line whole in the body", () => {
    const long = "word ".repeat(40).trim();
    const { title, body } = splitNote(`${long}\nsecond`);
    expect(body).toBe(`${long}\nsecond`);
    expect(title.length).toBeLessThanOrEqual(61);
    expect(title).toMatch(/word…$/);
  });
});

describe("titles and previews", () => {
  it("uses the first line when there is no title, and doesn't repeat it", () => {
    const text = { title: " ", body: "\nBuy milk\nand   eggs\n" };
    expect(noteTitle(text)).toBe("Buy milk");
    expect(notePreview(text)).toBe("and eggs");
    expect(notePreview({ title: "Shop", body: "Buy milk\neggs" })).toBe("Buy milk eggs");
  });

  it("has a name for an empty note", () => {
    expect(noteTitle({ title: "", body: "  " })).toBe("Empty note");
  });

  it("cuts at a word", () => {
    expect(shorten("one two three", 9)).toBe("one two…");
    expect(shorten("one", 9)).toBe("one");
    expect(shorten("abcdefghijkl", 5)).toBe("abcde…");
  });
});

describe("lists", () => {
  it("puts pinned notes first, then the newest change", () => {
    const list = [
      note("a", { updated_at: "2026-12-01T10:00:00.5+00:00" }),
      note("b", { updated_at: "2026-12-03T10:00:00Z" }),
      note("c", { pinned: true, updated_at: "2026-11-01T10:00:00Z" }),
    ];
    expect(sortNotes(list).map((n) => n.id)).toEqual(["c", "b", "a"]);
  });

  it("finds words in the title and the body", () => {
    const list = [note("Interview", { body: "Système design" }), note("Shopping")];
    expect(filterNotes(list, "systeme interview").map((n) => n.id)).toEqual(["Interview"]);
    expect(filterNotes(list, " ")).toHaveLength(2);
  });
});

it("shows unsaved text in the list, for known and for new notes", () => {
  const unsaved = [
    { id: "a", title: "A", body: "newer" },
    { id: "new", title: "Fresh", body: "" },
  ] as OpenNote[];
  const list = withUnsaved([note("a", { pinned: true }), note("b")], unsaved, new Date("2026-12-27T10:00:00Z"));
  expect(list.map((n) => [n.id, n.body, n.pinned, Boolean(n.unsaved)])).toEqual([
    ["a", "newer", true, true],
    ["new", "", false, true],
    ["b", "", false, false],
  ]);
});

describe("findLinks", () => {
  const hrefs = (text: string) => findLinks(text).map((l) => l.href);

  it("finds web addresses without the punctuation around them", () => {
    expect(hrefs("See https://a.com/x?y=1. (or www.b.org/page) and https://a.com/x?y=1!")).toEqual([
      "https://a.com/x?y=1",
      "https://www.b.org/page",
    ]);
    expect(hrefs("https://en.wikipedia.org/wiki/Page_(computer_memory)")).toEqual([
      "https://en.wikipedia.org/wiki/Page_(computer_memory)",
    ]);
    expect(findLinks("https://www.a.com/")[0].label).toBe("a.com");
  });

  it("ignores anything that isn't http", () => {
    expect(hrefs("javascript:alert(1) data:text/html,x file:///etc https:// www. a.b")).toEqual([]);
    expect(hrefs('https://a.com/"onclick="x')).toEqual(["https://a.com/"]);
  });
});

describe("using the text elsewhere", () => {
  it("copies title and body", () => {
    expect(noteAsText({ title: "A", body: "b\nc\n" })).toBe("A\n\nb\nc");
    expect(noteAsText({ title: "", body: "b" })).toBe("b");
  });

  it("makes a task and keeps everything in it", () => {
    expect(textToTask({ title: "Shop", body: "milk" })).toEqual({ title: "Shop", details: "milk" });
    expect(textToTask({ title: "", body: "Shop\nmilk" })).toEqual({ title: "Shop", details: "milk" });
    const long = "word ".repeat(50).trim();
    const task = textToTask({ title: long, body: "x" });
    expect(task.title.length).toBeLessThanOrEqual(201);
    expect(task.details).toBe(`${long}\n\nx`);
  });
});
