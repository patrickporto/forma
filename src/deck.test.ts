import { expect, test } from "bun:test";
import {
  makeSlide,
  composeDeck,
  deckBlock,
  readDeck,
  requestsDeck,
  mergeDeck,
  type Deck,
} from "./deck";
import { powerPoint } from "./deck-export";
import JSZip from "jszip";
const deck: Deck = {
  theme: "Paper",
  slides: [
    makeSlide("cover", "Hello", "World", "Intro notes"),
    makeSlide("list", "Next", "Body"),
  ],
};
test("versions preserve IDs, positions and speaker notes on targeted revisions", () => {
  const prior = readDeck([deckBlock(deck)])!;
  prior.slides[0].items[0].x = 120;
  const next = composeDeck(
    {
      title: "Demo",
      action: "update",
      slides: [{ id: prior.slides[0].id, title: "Edited", body: "World" }],
    },
    prior,
  );
  expect(next.slides[0].items[0]).toMatchObject({
    text: "Edited",
    x: 120,
    id: prior.slides[0].items[0].id,
  });
  expect(next.slides[0].notes).toBe("Intro notes");
  expect(requestsDeck("Crie uma apresentação com cinco slides")).toBe(true);
  expect(requestsDeck("Turn the whiteboard into a presentation")).toBe(true);
  expect(requestsDeck("Como faço uma apresentação?")).toBe(false);
});
test("merge isolated edits without silently overwriting concurrent text", () => {
  const local = structuredClone(deck),
    remote = structuredClone(deck);
  local.slides[0].notes = "a";
  remote.slides[1].notes = "b";
  expect(mergeDeck(deck, local, remote)?.slides.map((s) => s.notes)).toEqual([
    "a",
    "b",
  ]);
  remote.slides[0].notes = "c";
  expect(mergeDeck(deck, local, remote)).toBeUndefined();
});
test("PowerPoint export contains editable slide text and notes", async () => {
  const file = await powerPoint(deck, "Demo").write({
    outputType: "nodebuffer",
  });
  const archive = await JSZip.loadAsync(file as Buffer);
  expect(
    await archive.file("ppt/slides/slide1.xml")!.async("string"),
  ).toContain("Hello");
  expect(
    await archive.file("ppt/notesSlides/notesSlide1.xml")!.async("string"),
  ).toContain("Intro notes");
});

import { fragments, ornaments } from "./deck-design";
test("visual layouts preserve editable data and fall back for dense text", async () => {
  const data = composeDeck({
    action: "create",
    title: "Example",
    slides: [
      { title: "Cities", body: "Pilot" },
      { title: "Outcomes", body: "12 | districts\n24 km | routes" },
      { title: "Process", body: "1. Listen\n2. Test\n3. Review" },
    ],
  });
  const [cover, metrics, steps] = data.slides;
  expect(ornaments(data, cover).length).toBeGreaterThan(1);
  expect(metrics.layout).toBe("metrics");
  expect(steps.layout).toBe("steps");
  for (const s of [metrics, steps]) {
    const body = s.items[1];
    const parts = fragments(data, s, body);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      expect(p.x + p.w).toBeLessThanOrEqual(body.x + body.w + 0.01);
      expect(p.y + p.h).toBeLessThanOrEqual(body.y + body.h);
    }
  }
  const long = { ...steps.items[1], text: "Short\n" + "long ".repeat(250) };
  expect(fragments(data, steps, long)).toEqual([long]);
  const zip = await JSZip.loadAsync(
    (await powerPoint(data, "Example").write({
      outputType: "nodebuffer",
    })) as Buffer,
  );
  const xml = await zip.file("ppt/slides/slide2.xml")!.async("string");
  expect(xml).toContain(">24 km<");
  expect(xml).toContain(">routes<");
});
