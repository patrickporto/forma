import { tr } from "./i18n";
import { ServerBlockNoteEditor } from "@blocknote/server-util";
import { getDocument } from "@blocknote/server-util/dom";
import type { PartialBlock } from "@blocknote/core";
import { z } from "zod";

const editor = ServerBlockNoteEditor.create();
const inline = z.object({
  type: z.literal("text"),
  text: z.string(),
  styles: z
    .object({
      bold: z.boolean().optional(),
      italic: z.boolean().optional(),
      underline: z.boolean().optional(),
      strike: z.boolean().optional(),
      code: z.boolean().optional(),
    })
    .default({}),
});
const block = z.object({
  id: z
    .string()
    .optional()
    .describe("Keep the existing block ID when revising."),
  type: z.enum([
    "heading",
    "paragraph",
    "bulletListItem",
    "numberedListItem",
    "checkListItem",
    "quote",
    "codeBlock",
  ]),
  props: z
    .object({
      level: z.number().int().min(1).max(3).optional(),
      checked: z.boolean().optional(),
      language: z.string().optional(),
    })
    .optional(),
  content: z
    .union([z.string(), z.array(inline)])
    .describe("Plain text or spans with native styles."),
});
export const documentInput = z.object({
  title: z.string().min(1).max(180),
  action: z.enum(["create", "update"]),
  blocks: z
    .array(
      z.union([
        block.extend({ children: z.array(block).optional() }),
        z.object({
          keepId: z
            .string()
            .describe(
              "ID of an existing block to keep intact, including tables and children.",
            ),
        }),
      ]),
    )
    .min(1)
    .max(2000),
});
export function normalize(blocks: PartialBlock[]) {
  if (!blocks.length || JSON.stringify(blocks).length > (blocks.length===1 && blocks[0]?.type==="codeBlock" && ["forma-whiteboard","forma-slides"].includes(blocks[0].props?.language??"")?7500000:2000000))
    throw Error(tr("Invalid document size"));
  const node = editor._blocksToProsemirrorNode(blocks);
  node.check();
  const ids = new Set<string>();
  const result = editor._prosemirrorNodeToBlocks(node);
  function check(items: typeof result) {
    for (const b of items) {
      if (ids.has(b.id)) throw Error(tr("Duplicate block ID"));
      ids.add(b.id);
      check(b.children);
    }
  }
  check(result);
  return { blocks: result, text: node.textBetween(0, node.content.size, "\n") };
}
export async function convertLegacy(text: string) {
  const legacy = ServerBlockNoteEditor.create({}, getDocument());
  const blocks = await legacy.tryParseMarkdownToBlocks(text);
  return blocks.length
    ? blocks
    : [{ type: "paragraph" as const, content: text }];
}

export function resolveBlocks(
  input: z.infer<typeof documentInput>,
  previous?: string,
) {
  const before: PartialBlock[] = previous ? JSON.parse(previous) : [];
  return input.blocks.map((b) => {
    if (!("keepId" in b)) return b;
    const existing = before.find((v) => v.id === b.keepId);
    if (!existing) throw Error(tr("Source block not found"));
    return existing;
  }) as PartialBlock[];
}

export function publicDocument(blocks: PartialBlock[]) {
  return ServerBlockNoteEditor.create({}, getDocument()).blocksToHTMLLossy(
    blocks,
  );
}
