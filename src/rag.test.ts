import { test, expect } from "bun:test";
import {
  conversationalOnly,
  passages,
  relevantText,
  sourceExcerpt,
} from "./rag";

test("retrieval keeps provenance across long sections and isolates the next section", () => {
  const parts = passages(
    "# Report\n## North\n" +
      "Receita. ".repeat(600) +
      "Cacau dourado\n## South\nCafe",
    "sales.md",
  );
  expect(parts.length).toBeGreaterThan(3);
  expect(
    parts
      .slice(0, -1)
      .every((p) => p.startsWith("sales.md › Report › North\n")),
  ).toBe(true);
  expect(parts.at(-1)).toStartWith("sales.md › Report › South\n");
  expect(parts.at(-1)).not.toContain("Cacau");
});
test("attachment budget includes distant query matches with accents and page references", () => {
  const body =
    "# Page 1\n" +
    "apple ".repeat(9000) +
    "\n# Page 2\n" +
    "pear ".repeat(140) +
    "Orquídea branca\n# Page 3\n" +
    "orange ".repeat(8000);
  const result = relevantText(body, "Qual a cor da orquidea?", 3000);
  expect(result.length).toBeLessThanOrEqual(3000);
  expect(result).toContain("Page 2");
  expect(result).toContain("Orquídea branca");
  const part = passages(body, "report.pdf").find((s) =>
    s.includes("Orquídea"),
  )!;
  expect(sourceExcerpt(part, "orquidea")).toContain("report.pdf › Page 2");
  expect(sourceExcerpt(part, "orquidea")).toContain("Orquídea branca");
});

test("simple personal questions skip retrieval unless evidence is requested", () => {
  for (const text of ["Qual é o meu nome?", "What's my name?", "Oi!"])
    expect(conversationalOnly(text)).toBe(true);
  for (const text of [
    "Qual é o meu nome no contrato?",
    "What's my name? Cite the file.",
    "Oi, procure o relatório",
  ])
    expect(conversationalOnly(text)).toBe(false);
});
