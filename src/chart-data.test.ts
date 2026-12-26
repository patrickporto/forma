import { test, expect } from "bun:test";
import { compatible, csv, value, type ChartData } from "./chart-data";
const base: ChartData = {
  title: "Teste",
  kind: "bars",
  columns: ["Ano", "Valor"],
  rows: [
    [2024, 0],
    [2025, 10],
  ],
};
test("validates data types and supports legacy bar charts", () => {
  expect(compatible(base)).toEqual([
    "bars",
    "line",
    "area",
    "donut",
    "scatter",
  ]);
  expect(
    compatible({
      ...base,
      rows: [
        ["A", -1],
        ["B", null],
      ],
    }),
  ).toEqual(["bars", "line", "area"]);
  expect(
    compatible({
      ...base,
      rows: [
        ["A", 0],
        ["B", 0],
      ],
    }),
  ).not.toContain("donut");
  expect(
    compatible({
      ...base,
      rows: [
        ["A", 10],
        ["A", 15],
      ],
    }),
  ).not.toContain("donut");
  expect(compatible({ ...base, rows: [["A", "20%"]] })).toEqual([]);
  expect(compatible({ ...base, rows: [["A", null]] })).toEqual([]);
  expect(
    compatible({
      ...base,
      columns: ["País", "A", "B"],
      rows: [["Brasil", 1, 2]],
    }),
  ).toContain("stacked");
});
test("CSV escapes text and formulas and preserves numbers, zeros and gaps", () => {
  const text = csv({
    ...base,
    rows: [
      ["=42", -1.5],
      ['a;"b"', 0],
      ["c", null],
    ],
  });
  expect(text).toContain('"\'=42";-1,5');
  expect(text).toContain('"a;""b""";0');
  expect(text.endsWith('"c";')).toBe(true);
  expect(value(32.5, "%")).toBe("32.5%");
  expect(value(null)).toBe("—");
  expect(value(12000, "R$")).toBe("R$ 12,000");
});
