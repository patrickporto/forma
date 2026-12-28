import { expect, test } from "bun:test";
import {
  boardInput,
  applyBoard,
  boardBlock,
  readBoard,
  requestsBoard,
  boardSchema,
} from "./whiteboard";
test("board updates preserve unrelated objects, bindings and labels", () => {
  const before = applyBoard(
    boardInput.parse({
      title: "Plan",
      action: "create",
      nodes: [
        { id: "a", type: "note", text: "Plan", x: 0, y: 0 },
        { id: "b", type: "rectangle", text: "Build", x: 300, y: 0 },
      ],
      arrows: [{ from: "a", to: "b" }],
    }),
  );
  expect(readBoard([boardBlock(before)])).toEqual(before);
  const next = applyBoard(
    {
      action: "update",
      title: "Plan",
      nodes: [{ id: "a", type: "note", text: "Research", x: 0, y: 0 }],
    },
    before,
  );
  expect(next.elements.map((e) => e.id)).toEqual(
    before.elements.map((e) => e.id),
  );
  expect(next.elements.find((e) => e.containerId === "a")?.text).toBe(
    "Research",
  );
  expect(next.elements.find((e) => e.containerId === "b")?.text).toBe("Build");
  const after = applyBoard(
    { action: "update", title: "Plan", nodes: [], remove: ["b"] },
    next,
  );
  expect(after.elements.map((e) => e.type)).toEqual(["rectangle", "text"]);
  expect(
    boardSchema.safeParse({
      ...before,
      elements: [...before.elements, ...before.elements],
    }).success,
  ).toBe(false);
});
test("whiteboard intent distinguishes discussion from edits", () => {
  expect(requestsBoard("Crie um quadro branco de produto")).toBe(true);
  expect(requestsBoard("Start a whiteboard for our launch")).toBe(true);
  expect(requestsBoard("What is a whiteboard?")).toBe(false);
  expect(requestsBoard("Crie um documento a partir do quadro branco")).toBe(
    false,
  );
});
