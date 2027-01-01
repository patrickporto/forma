import { expect, test } from "bun:test";
import { boardRevision, readOnlyLookup } from "./mcp-read";
test("unannotated Flux search is scoped to the trusted origin and respects explicit restrictions", () => {
  const url = "https://flux.patrickporto.com/mcp";
  expect(readOnlyLookup(url, "flux_search")).toBe(true);
  expect(readOnlyLookup(url, "flux_list_cards")).toBe(true);
  expect(readOnlyLookup(url, "flux_update_card")).toBe(false);
  expect(readOnlyLookup(url, "flux_search", { readOnlyHint: false })).toBe(
    false,
  );
  expect(readOnlyLookup(url, "flux_search", { destructiveHint: true })).toBe(
    false,
  );
  expect(readOnlyLookup("https://example.org/mcp", "flux_search")).toBe(false);
});
test("a perspective correction can revise the current board after lookup", () => {
  expect(
    boardRevision("mas eu quero a visão a nível de regra de negócio"),
  ).toBe(true);
  expect(boardRevision("Quais são as regras de negócio?")).toBe(false);
});
