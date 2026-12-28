import { test, expect } from "bun:test";
import { calculate } from "./sheet-calc";
import {
  sheetBlock,
  readSheet,
  columnLabel,
  requestsSheet,
  sheetInput,
} from "./sheet";
test("spreadsheet formulas survive revisions and recalculate references", () => {
  const rows = readSheet([
    sheetBlock([
      ["Cost", "Tax", "Total"],
      [100, "=A2*0.1", "=SUM(A2:B2)"],
      [200, "=A3*0.1", "=SOMA(A3;B3)"],
      ['=SE(C2>50;"yes;ok";"no")', "=MÉDIA(A2:A3)", "=SUM(C2:C3)"],
    ]),
  ])!;
  expect(calculate(rows)[3]).toEqual(["yes;ok", "150", "330"]);
  rows[1][0] = 300;
  expect(calculate(rows)[3][2]).toBe("550");
  expect(calculate([["=1/0", "=B1"]])[0]).toEqual(["#DIV/0!", "#CYCLE!"]);
  expect(columnLabel(51)).toBe("AZ");
});
test("spreadsheet routing and bounds", () => {
  for (const text of [
    "Crie uma planilha de custos",
    "Faça uma planilha",
    "Please create a spreadsheet",
  ])
    expect(requestsSheet(text)).toBe(true);
  for (const text of [
    "Como criar uma planilha?",
    "Crie um site sobre planilhas",
    "What is a spreadsheet?",
  ])
    expect(requestsSheet(text)).toBe(false);
  expect(
    sheetInput.safeParse({
      title: "Sheet",
      action: "create",
      rows: [Array(53).fill(1)],
    }).success,
  ).toBe(false);
});
