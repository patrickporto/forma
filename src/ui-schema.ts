import { graphSchema } from "./diagram";
import { z } from "zod";
import { kinds } from "./chart-data";
export const dataSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(kinds),
  columns: z.array(z.string().trim().min(1).max(100)).min(1).max(12),
  rows: z
    .array(
      z
        .array(z.union([z.number(), z.string().max(4000), z.null()]))
        .min(1)
        .max(12),
    )
    .min(1)
    .max(500),
  unit: z
    .string()
    .trim()
    .max(32)
    .optional()
    .describe("Shared unit such as R$, % or kg. Use 32 for 32%."),
  insight: z
    .string()
    .trim()
    .max(480)
    .optional()
    .describe("A short conclusion supported by the data."),
  source: z
    .string()
    .trim()
    .max(300)
    .optional()
    .describe("Actual source, only if known."),
  illustrative: z
    .boolean()
    .optional()
    .describe("True for simulated or example data."),
});
const title = z.string().trim().min(1).max(140);
const label = z.string().trim().min(1).max(600);
export const uiBlock = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("markdown"),
      text: z.string().trim().min(1).max(24000),
    }),
    z.object({
      type: z.literal("metrics"),
      items: z
        .array(
          z.object({
            label: title,
            value: z.string().min(1).max(80),
            note: title.optional(),
          }),
        )
        .min(1)
        .max(6),
    }),
    z.object({
      type: z.literal("checklist"),
      title,
      items: z.array(label).min(1).max(24),
    }),
    z.object({
      type: z.literal("details"),
      title,
      items: z
        .array(
          z.object({ label: title, text: z.string().trim().min(1).max(4000) }),
        )
        .min(1)
        .max(12),
    }),
    z.object({
      type: z.literal("comparison"),
      title,
      options: z.array(title).min(2).max(5),
      criteria: z
        .array(z.object({ label: title, values: z.array(label).min(2).max(5) }))
        .min(1)
        .max(16),
    }),
    z.object({
      type: z.literal("timeline"),
      title,
      items: z
        .array(
          z.object({ when: title, label: title, detail: label.optional() }),
        )
        .min(1)
        .max(18),
    }),
    z.object({ type: z.literal("flow"), title, graph: graphSchema }),
    z.object({
      type: z.literal("diagram"),
      title,
      code: z.string().trim().min(1).max(16000),
    }),
    z.object({ type: z.literal("data"), data: dataSchema }),
    z.object({
      type: z.literal("suggestions"),
      items: z.array(title).min(1).max(4),
    }),
  ])
  .refine(
    (b) =>
      b.type !== "comparison" ||
      (new Set(b.options).size === b.options.length &&
        b.criteria.every((c) => c.values.length === b.options.length)),
  )
  .refine(
    (b) =>
      b.type !== "data" ||
      b.data.rows.every((row) => row.length === b.data.columns.length),
  );
export const uiSchema = z.object({ blocks: z.array(uiBlock).min(1).max(12) });
export type UIBlock = z.infer<typeof uiBlock>;

// Emit only complete blocks. Track string escapes across provider chunks.
export function blockReader() {
  let depth = 0,
    quoted = false,
    escape = false,
    raw = "",
    count = 0;
  return (chunk: string) => {
    const complete: UIBlock[] = [];
    for (const c of chunk) {
      if (count >= 12) break;
      if (depth >= 2) raw += c;
      if (quoted) {
        if (escape) escape = false;
        else if (c === "\\") escape = true;
        else if (c === '"') quoted = false;
        continue;
      }
      if (c === '"') quoted = true;
      else if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") {
        depth--;
        if (depth === 2 && c === "}") {
          try {
            const result = uiBlock.safeParse(
              JSON.parse(raw.trim().replace(/^,\s*/, "")),
            );
            if (result.success) complete.push(result.data);
          } catch {
            /* Final SDK validation handles malformed input. */
          }
          raw = "";
          count++;
        }
      }
    }
    return complete;
  };
}
