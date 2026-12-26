import { test, expect } from "bun:test";
import type { Block } from "@blocknote/core";
import { compareBlocks } from "./document-review";
function block(id: string, text = id): Block {
  return {
    type: "paragraph",
    id,
    content: [{ type: "text", text, styles: {} }],
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
    },
    children: [],
  };
}
test("revision comparison keeps insertions and deletions separate from edits", () => {
  const diff = compareBlocks(
    [block("a"), block("b"), block("c")],
    [block("x"), block("a", "edit"), block("c")],
  );
  expect(diff.map((c) => [c.before?.id, c.after?.id])).toEqual([
    [undefined, "x"],
    ["a", "a"],
    ["b", undefined],
  ]);
  expect(diff[0].order).toEqual(["x", "a", "c"]);
});
test("matches unchanged text after the model regenerated IDs", () => {
  expect(
    compareBlocks(
      [block("a", "same"), block("b", "last")],
      [block("c", "same"), block("d", "new"), block("e", "last")],
    ).map((c) => c.after?.id),
  ).toEqual(["d"]);
});
