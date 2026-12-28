import { test, expect } from "bun:test";
import { combine } from "./live-merge";
test("collaboration merges distinct cells and detects conflicting edits", () => {
  expect(combine("sheet", [[1, 2]], [[3, 2]], [[1, 4]])).toEqual([[3, 4]]);
  expect(combine("sheet", [[1]], [[2]], [[3]])).toBeUndefined();
});
test("collaboration preserves independent edits and detects delete versus edit", () => {
  const a = { id: "a", text: "A" },
    b = { id: "b", text: "B" },
    x = { ...a, text: "x" },
    y = { ...b, text: "y" };
  expect(combine("document", [a, b], [x, b], [a, y])).toEqual([x, y]);
  expect(combine("document", [a, b], [b], [x, b])).toBeUndefined();
});
