import { expect, test } from "bun:test";
import { blockReader, uiSchema } from "./ui-schema";
import { responseText } from "./response-text";

test("incremental components handle split strings and nested rows", () => {
  const value = uiSchema.parse({
    blocks: [
      { type: "markdown", text: 'Use {"ok":true} and \\ in a string.' },
      {
        type: "data",
        data: {
          title: "Numbers",
          kind: "bars",
          columns: ["Day", "Count"],
          rows: [["Mon", 3]],
        },
      },
      { type: "checklist", title: "Plan", items: ["Check"] },
      { type: "suggestions", items: ["What next?"] },
    ],
  });
  const read = blockReader();
  expect([...JSON.stringify(value)].flatMap(read)).toEqual(value.blocks);
  const text = responseText({ ...value, checked: { "2-0": true } });
  expect(text).toContain("[x] Check");
  expect(text).not.toContain("What next?");
  expect(responseText(value, true)).not.toContain("[ ]");
});
test("reject unknown components, malformed rows and empty answers", () => {
  for (const blocks of [
    [],
    [{ type: "script", code: "alert()" }],
    [
      {
        type: "comparison",
        title: "Plans",
        options: ["A", "B", "C"],
        criteria: [{ label: "Cost", values: ["1", "2"] }],
      },
    ],
    [
      {
        type: "data",
        data: {
          title: "Incomplete",
          kind: "table",
          columns: ["A", "B"],
          rows: [[1]],
        },
      },
    ],
  ]) {
    expect(uiSchema.safeParse({ blocks }).success).toBe(false);
    expect(blockReader()(JSON.stringify({ blocks }))).toEqual([]);
  }
});
