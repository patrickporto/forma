import { test, expect } from "bun:test";
import {
  normalizeForm,
  readForm,
  activeAnswers,
  validAnswers,
  answersSchema,
} from "./questions";
test("hidden branches never enter a decision", () => {
  const form = normalizeForm({
    questions: [
      { id: "voice", title: "Voice?", type: "confirm" },
      {
        id: "language",
        type: "text",
        title: "Language?",
        dependsOn: { id: "voice", value: "Yes" },
      },
    ],
  });
  expect(validAnswers(form, { voice: ["Yes"] })).toBe(false);
  expect(activeAnswers(form, { voice: ["No"], language: ["Spanish"] })).toEqual(
    { voice: ["No"] },
  );
  expect(() =>
    normalizeForm({ questions: form.questions.toReversed() }),
  ).toThrow();
  expect(answersSchema.safeParse({ constructor: ["value"] }).success).toBe(
    false,
  );
});
test("rankings and numeric bounds are enforced", () => {
  const form = normalizeForm({
    questions: [
      {
        id: "rank",
        type: "rank",
        title: "Order",
        options: [{ label: "A" }, { label: "B" }],
      },
      { id: "value", type: "slider", title: "Level", min: 1, max: 3 },
    ],
  });
  expect(validAnswers(form, { rank: ["A", "A"], value: ["2"] })).toBe(false);
  expect(validAnswers(form, { rank: ["B", "A"], value: ["4"] })).toBe(false);
  expect(validAnswers(form, { rank: ["B", "A"], value: ["2"] })).toBe(true);
  expect(
    readForm('{"question":"Direction?","options":["Left","Right"]}').legacy,
  ).toBe(true);
});
