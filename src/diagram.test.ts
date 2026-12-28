import { expect, test } from "bun:test";
import ELK from "elkjs/lib/elk.bundled.js";
import { layout, draw } from "./diagram-render";
import { parseFlow, boardFromDrawing, boardFlow, graphSchema } from "./diagram";
import { composeDeck, readDeck, deckBlock } from "./deck";
import { boardSchema } from "./whiteboard";
const code =
  "flowchart LR\nA[API] --> B{Valid?}\nB -->|yes| C[PostgreSQL]\nB -->|no| D(Retry)\nD --> A";
test("flow routing, service icons, editable whiteboard and reverse export", async () => {
  const g = parseFlow(code)!;
  expect(g.nodes.length).toBe(4);
  const drawing = await layout(g, new ELK());
  expect(drawing.edges.every((e) => e.points.length >= 2)).toBe(true);
  expect(draw(drawing)).toContain("PostgreSQL");
  const board = boardSchema.parse(boardFromDrawing(drawing, "Flow"));
  expect(parseFlow(boardFlow(board))?.edges.length).toBe(4);
  expect(boardFlow(board)).toContain("yes");
});
test("validates references and keeps slide source through revisions", () => {
  expect(
    graphSchema.safeParse({
      nodes: [{ id: "a", label: "A" }],
      edges: [{ from: "a", to: "b" }],
    }).success,
  ).toBe(false);
  expect(parseFlow("graph LR\nA → B")?.edges.length).toBe(1);
  expect(parseFlow("sequenceDiagram\nA->>B: Text")).toBeUndefined();
  const spec = {
    action: "create" as const,
    title: "Test",
    slides: [{ title: "Flow", body: "", diagram: code }],
  };
  const deck = composeDeck(spec);
  const next = composeDeck(
    { ...spec, action: "update", slides: [{ title: "Updated", body: "" }] },
    deck,
  );
  expect(
    readDeck([deckBlock(next)])?.slides[0].items.find(
      (i) => i.type === "diagram",
    )?.diagram,
  ).toBe(code);
});
