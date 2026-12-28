import { deckBlock, makeSlide } from "./deck";
import { z } from "zod";
import type { PartialBlock } from "@blocknote/core";
export const outlineSchema = z.object({
  title: z.string().trim().min(1).max(180),
  sections: z
    .array(
      z.object({
        heading: z.string().max(160),
        points: z.array(z.string().max(1500)).min(1).max(12),
      }),
    )
    .min(1)
    .max(40),
});
export function boardOutput(
  outline: z.infer<typeof outlineSchema>,
  format: "document" | "slides",
): PartialBlock[] {
  if (format === "document")
    return outline.sections.flatMap(({ heading, points }): PartialBlock[] => [
      { type: "heading", props: { level: 2 }, content: heading },
      ...points.map((content) => ({ type: "paragraph" as const, content })),
    ]);
  return [
    deckBlock({
      theme: "Paper",
      slides: outline.sections.map(({ heading, points }) =>
        makeSlide("list", heading, points.map((p) => "• " + p).join("\n")),
      ),
    }),
  ];
}
