import { expect, test } from "bun:test";
import { feedbackProfile } from "./feedback";
const vote = { source: "a", rating: 1, size: 200, site: 0, structured: 0 };
test("style patterns need repeated positive votes and respect contradictory feedback", () => {
  expect(feedbackProfile([vote]).chat).toBe("");
  expect(feedbackProfile([vote, vote, vote]).chat).toContain("short answers");
  expect(
    feedbackProfile([
      { ...vote, rating: -1, reason: "long" },
      { ...vote, rating: -1, reason: "short" },
    ]).chat,
  ).toBe("");
});
test("specialists and retrieval use distinct signals", () => {
  const p = feedbackProfile([
    vote,
    { ...vote, site: 1, rating: -1, source: "b", reason: "format" },
    { ...vote, rating: -1, source: "c", reason: "incorrect" },
  ]);
  expect(p.chat).not.toContain("mobile");
  expect(p.site).toContain("mobile");
  expect(p.weights.get("a")).toBeGreaterThan(1);
  expect(p.weights.get("b")).toBeLessThan(1);
  expect(p.weights.get("c")).toBe(0);
});
