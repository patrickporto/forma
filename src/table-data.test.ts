import { expect, test } from "bun:test";
import { sheetValues, filterData, statusTone, fluxTable } from "./table-data";
import { csv, type ChartData } from "./chart-data";
const data: ChartData = {
  kind: "table",
  columns: ["Item", "Status", "Amount"],
  title: "Report",
  rows: [
    ["Água", "Done", 42],
    ["Tea", "Done", null],
    ["Coffee", "In progress", 42],
    ["=1+1", "Done", "42"],
  ],
};
test("filters combine typed values, accents and search across fields", () => {
  expect(filterData(data, "agua done", { 2: "42" }).rows).toEqual([
    data.rows[0],
  ]);
  expect(filterData(data, "", { 1: '"Done"', 2: "42" }).rows).toEqual([
    data.rows[0],
  ]);
  expect(filterData(data, "", { 2: "null" }).rows).toEqual([data.rows[1]]);
  expect(statusTone("Situação", "Concluída")).toBe("green");
  expect(statusTone("Item", "Done")).toBeUndefined();
});
test("sheet exports keep numbers and treat formula-looking strings as text", () => {
  expect(sheetValues(data)[1][2]).toBe(42);
  expect(sheetValues(data).at(-1)?.[0]).toBe("'=1+1");
  expect(csv(data)).toContain("'=1+1");
});
test("Flux conversion keeps identifiers but drops private fields, including long descriptions", () => {
  const raw = JSON.stringify({
    data: [
      {
        title: "Test",
        key: "F-1",
        description: "x".repeat(25000),
        assignees: [{ name: "Ana", email: "private@example.com" }],
      },
    ],
    nextCursor: "next",
  });
  const converted = fluxTable(raw, "me:flux/flux_list_cards");
  expect(converted?.rows[0]).toEqual([
    "Test",
    null,
    null,
    "Ana",
    null,
    null,
    "F-1",
  ]);
  expect(converted?.insight).toBeTruthy();
  expect(JSON.stringify(converted)).not.toContain("private@example.com");
  expect(fluxTable(raw, "me:flux/other")).toBeUndefined();
  expect(fluxTable("invalid", "flux/flux_list_cards")).toBeUndefined();
});
