import { test, expect } from "bun:test";
import { splitChanges } from "./inline-diff";
test("inline changes reconstruct both versions and support mixed decisions", () => {
  const before = "A quiet morning by the blue sea.";
  const after = "A bright morning by the green sea.";
  const parts = splitChanges(before, after);
  expect(parts.map((p) => p.old).join("")).toBe(before);
  expect(parts.map((p) => p.next).join("")).toBe(after);
  expect(parts.filter((p) => p.old !== p.next)).toHaveLength(2);
  expect(parts.map((p) => (p.old === "quiet" ? p.next : p.old)).join("")).toBe(
    "A bright morning by the blue sea.",
  );
});
