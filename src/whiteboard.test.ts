import { expect, test } from "bun:test";
import {
  boardInput,
  applyBoard,
  tidyBoard,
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
test("wrapped labels grow frames and push adjacent groups away", () => {
  const b = applyBoard({
    action: "create",
    title: "Status",
    nodes: [
      {
        id: "group",
        type: "frame",
        x: 0,
        y: 0,
        width: 270,
        height: 240,
        text: "Done",
      },
      {
        id: "a",
        type: "note",
        frame: "group",
        x: 0,
        y: 0,
        text: "Business rules ".repeat(16),
      },
      { id: "b", type: "note", frame: "group", x: 0, y: 140, text: "Next" },
      { id: "other", type: "frame", x: 0, y: 250, text: "Next group" },
      { id: "c", type: "note", frame: "other", x: 25, y: 300, text: "Ready" },
    ],
  });
  const get = (id: string) => b.elements.find((e) => e.id === id)!;
  expect(get("b").y).toBeGreaterThan(get("a").y + get("a").height);
  expect(get("group").height).toBeGreaterThan(get("b").y + get("b").height);
  expect(get("other").y).toBeGreaterThan(get("group").height);
  expect(get("c").y - get("other").y).toBe(50);
  expect(b.elements.find((e) => e.containerId === "b")!.y).toBeGreaterThan(
    get("b").y,
  );
});
test("repair keeps arrow identity, is idempotent and leaves the original intact", () => {
  const b = applyBoard({
    action: "create",
    title: "Test",
    nodes: [
      { id: "a", type: "rectangle", text: "A", x: 0, y: 0 },
      { id: "b", type: "rectangle", text: "B", x: 0, y: 320 },
    ],
    arrows: [{ from: "a", to: "b" }],
  });
  b.elements.find((e) => e.id === "b")!.y = 20;
  const fixed = tidyBoard(b);
  expect(b.elements.find((e) => e.id === "b")!.y).toBe(20);
  expect(fixed.elements.find((e) => e.id === "b")!.y).toBe(148);
  const arrow = fixed.elements.find((e) => e.type === "arrow")!;
  expect(arrow.id).toBe(b.elements.find((e) => e.type === "arrow")!.id);
  expect(arrow.height).toBeCloseTo(16);
  expect(tidyBoard(fixed)).toEqual(fixed);
});
