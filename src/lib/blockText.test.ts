import { expect, it } from "vitest";
import { blocksText, toBlocks } from "./blockText";

it("reads the words out of blocks, links and nested blocks", () => {
  const blocks = [
    { type: "heading", content: [{ type: "text", text: "Plan" }] },
    { type: "paragraph", content: [{ type: "link", content: [{ type: "text", text: "the site" }] }, { type: "text", text: " first" }] },
    { type: "bulletListItem", content: "from the AI", children: [{ type: "paragraph", content: [{ type: "text", text: "inside" }] }] },
    { type: "paragraph", content: [] },
  ];
  expect(blocksText(blocks)).toBe("Plan the site first from the AI inside");
  expect(blocksText(JSON.stringify(blocks))).toBe(blocksText(blocks));
});

it("keeps plain text from old rows, and finds nothing in empty ones", () => {
  expect(toBlocks("buy milk\n\nand eggs")).toEqual([
    { type: "paragraph", content: "buy milk" },
    { type: "paragraph", content: "and eggs" },
  ]);
  expect([null, undefined, "", {}, "{}", []].map(blocksText)).toEqual(["", "", "", "", "", ""]);
});
