import { test, expect } from "bun:test";
import { convertLegacy, normalize, resolveBlocks } from "./blocks";
test("conversion and editing preserve nested tables and lists", async () => {
  const { blocks } = normalize(
    await convertLegacy(
      "# Título\n\n- **Item**\n  - Filho\n\n| A | B |\n|---|---|\n| 1 | 2 |",
    ),
  );
  expect(blocks[1].children[0].type).toBe("bulletListItem");
  expect(blocks[2].type).toBe("table");
  const next = normalize(
    resolveBlocks(
      {
        title: "Exemplo",
        action: "update",
        blocks: [
          { type: "heading", content: "Novo" },
          ...blocks.slice(1).map((b) => ({ keepId: b.id })),
        ],
      },
      JSON.stringify(blocks),
    ),
  );
  expect(JSON.stringify(next.blocks.slice(1))).toBe(
    JSON.stringify(blocks.slice(1)),
  );
});
