import { test, expect } from "bun:test";
import { context, preview, signature, tokens } from "./formula";
test("suggests compatible names and preserves surrounding expressions", () => {
  expect(context("=SO", 3).matches).toContain("SOMA");
  expect(context("=SU(A1)", 3).insert("SUM")).toEqual({
    value: "=SUM(A1)",
    pos: 5,
  });
  expect(context('="SUM', 5).matches).toEqual([]);
  const s = '=IF(SUM($A$1:A3)>0,"a,b""c",';
  expect(context(s, s.length).active).toEqual({ name: "IF", arg: 2 });
  expect(
    tokens(s)
      .filter((t) => t.kind === "ref")
      .map((t) => t.text),
  ).toEqual(["$A$1", "A3"]);
  expect(signature("SE").args.length).toBe(3);
});
test("preview evaluates without committing and flags broken suggestions", () => {
  const rows = [[1, 2, 3]],
    cell = { row: 0, col: 2 };
  expect(preview(rows, cell, "=SUM(A1:B1)*2").result).toBe("6");
  expect(preview(rows, cell, "=C1").invalid).toBe(true);
  expect(preview(rows, cell, "=BADFUNC()").invalid).toBe(true);
  expect(rows[0][2]).toBe(3);
});
