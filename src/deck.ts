import { z } from "zod";
import { v7 } from "uuid";
import type { Block } from "@blocknote/core";
export const themes = {
  Paper: {
    background: "#faf9f5",
    ink: "#202b28",
    accent: "#a94224",
    font: "Georgia",
  },
  Midnight: {
    background: "#111e33",
    ink: "#f7f8ff",
    accent: "#8edde3",
    font: "Arial",
  },
  Studio: {
    background: "#f0efff",
    ink: "#221b42",
    accent: "#6440bd",
    font: "Arial",
  },
  Forest: {
    background: "#143a31",
    ink: "#fff7e4",
    accent: "#c0e592",
    font: "Georgia",
  },
  Signal: {
    background: "#fff4e7",
    ink: "#331f20",
    accent: "#bc3530",
    font: "Arial",
  },
  Mono: {
    background: "#ffffff",
    ink: "#131313",
    accent: "#454545",
    font: "Courier New",
  },
} as const;
const color = z.string().regex(/^#[a-f0-9]{6}$/i);
const themeName = z.enum([
  "Paper",
  "Midnight",
  "Studio",
  "Forest",
  "Signal",
  "Mono",
]);
export const layouts = [
  "cover",
  "list",
  "split",
  "steps",
  "metrics",
  "quote",
  "blank",
] as const;
const layout = z.enum(layouts);
const key = z.string().uuid();
const element = z
  .object({
    id: key,
    type: z.enum(["text", "image", "shape", "diagram"]),
    diagram: z.string().min(1).max(16000).optional(),
    role: z.enum(["title", "body", "extra"]).optional(),
    x: z.number().min(0).max(960),
    y: z.number().min(0).max(540),
    w: z.number().min(8).max(960),
    h: z.number().min(8).max(540),
    text: z.string().max(6000).optional(),
    size: z.number().min(8).max(120).optional(),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    align: z.enum(["left", "center", "right"]).optional(),
    color: color.optional(),
    image: z
      .string()
      .regex(/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/)
      .optional(),
    round: z.boolean().optional(),
  })
  .refine((e) => e.type !== "diagram" || !!e.diagram)
  .refine((e) => e.type !== "image" || !!e.image);
const slide = z.object({
  id: key,
  layout,
  items: z.array(element).max(80),
  notes: z.string().max(6000),
  hidden: z.boolean().optional(),
  background: color.optional(),
  comments: z
    .array(
      z.object({
        id: key,
        text: z.string().min(1).max(1000),
        resolved: z.boolean(),
      }),
    )
    .max(100),
});
export const deckSchema = z
  .object({
    theme: themeName,
    accent: color.optional(),
    font: z.enum(["Arial", "Georgia", "Courier New"]).optional(),
    slides: z.array(slide).min(1).max(100),
  })
  .refine(
    (d) =>
      d.slides.some((s) => !s.hidden) &&
      new Set(d.slides.map((s) => s.id)).size === d.slides.length &&
      d.slides.every(
        (s) => new Set(s.items.map((i) => i.id)).size === s.items.length,
      ) &&
      JSON.stringify(d).length <= 6000000,
  );
export type Deck = z.infer<typeof deckSchema>;
export type Slide = Deck["slides"][number];
export type Item = Slide["items"][number];
export function makeSlide(
  style: Slide["layout"] = "cover",
  title = "",
  body = "",
  notes = "",
): Slide {
  const split = style === "split",
    cover = style === "cover",
    quote = style === "quote";
  function text(
    role: "title" | "body",
    value: string,
    x: number,
    y: number,
    w: number,
    h: number,
    size: number,
  ): Item {
    return {
      id: v7(),
      type: "text",
      role,
      text: value,
      x,
      y,
      w,
      h,
      size,
      bold: role === "title" && !quote,
      italic: quote && role === "title",
      align: quote ? "center" : "left",
    };
  }
  const items: Item[] =
    style === "blank"
      ? []
      : [
          text(
            "title",
            title,
            64,
            cover || quote ? 115 : split ? 116 : 55,
            cover ? 536 : split ? 355 : 832,
            cover || quote ? 206 : split ? 300 : 115,
            cover ? 62 : quote ? 52 : split ? 45 : 44,
          ),
          text(
            "body",
            body,
            split ? 475 : 64,
            cover || quote ? 334 : split ? 116 : 182,
            cover ? 536 : split ? 422 : 832,
            cover || quote ? 132 : split ? 350 : 307,
            cover ? 24 : quote ? 22 : 26,
          ),
        ];
  return { id: v7(), layout: style, items, notes, comments: [] };
}
export function fitSize(e: Item) {
  const text = e.text || "";
  let size = e.size || 24;
  for (; size > 9; size--) {
    const width = Math.max(1, Math.floor(e.w / (size * 0.57)));
    let lines = 0;
    for (const line of text.split("\n")) {
      let remaining = width;
      lines++;
      for (const word of line.split(" ")) {
        if (word.length > remaining && remaining < width) {
          lines++;
          remaining = width;
        }
        lines += Math.floor(Math.max(0, word.length - 1) / width);
        remaining -= (word.length % width || word.length) + 1;
      }
    }
    if (lines * size * 1.22 <= e.h) break;
  }
  return size;
}
export const deckInput = z.object({
  title: z.string().trim().min(1).max(180),
  action: z.enum(["create", "update"]),
  theme: themeName.optional(),
  accent: color.optional(),
  slides: z
    .array(
      z.object({
        id: key.optional(),
        layout: layout.optional(),
        diagram: z.string().max(16000).optional(),
        title: z.string().max(300),
        body: z.string().max(5000),
        notes: z.string().max(6000).optional(),
      }),
    )
    .min(1)
    .max(100),
});
function suggestedLayout(index: number, body: string): Slide["layout"] {
  if (!index) return "cover";
  const lines = body.trim().split(/\n+/);
  if (lines.length >= 2 && lines.length <= 4) {
    if (lines.every((line) => /^.{1,14}\s*\|.+/.test(line))) return "metrics";
    if (lines.every((line) => /^\d+[.)]\s+/.test(line))) return "steps";
  }
  return lines.length === 1 && body.length < 240 ? "split" : "list";
}
export function composeDeck(
  input: z.infer<typeof deckInput>,
  prior?: Deck,
): Deck {
  const slides = input.slides.map((s, i) => {
    const old =
      prior &&
      prior.slides.length === input.slides.length &&
      input.slides.every((row) => !row.id)
        ? prior.slides[i]
        : prior?.slides.find((p) => p.id === s.id);
    if (s.id && !old) throw Error("Unknown slide");
    const slide = makeSlide(
      s.layout ?? old?.layout ?? suggestedLayout(i, s.body),
      s.title,
      s.body,
      s.notes ?? old?.notes,
    );
    if (s.diagram) {
      const base = makeSlide("list", s.title, "", slide.notes);
      const title = base.items[0];
      title.h = 75;
      title.size = 34;
      const prev = old?.items.find((e) => e.type === "diagram");
      const graphic: Item = {
        id: v7(),
        type: "diagram",
        role: "extra",
        x: 64,
        y: 142,
        w: s.body ? 500 : 832,
        h: 355,
        ...prev,
        diagram: s.diagram,
      };
      const copy: Item[] = s.body
        ? [{ ...base.items[1], x: 590, y: 142, w: 305, h: 355, size: 21 }]
        : [];
      return {
        ...base,
        ...old,
        layout: "list" as const,
        notes: slide.notes,
        items: [
          {
            ...title,
            id: old?.items.find((e) => e.role === "title")?.id ?? title.id,
          },
          ...copy,
          graphic,
          ...(old?.items.filter(
            (e) => e.role === "extra" && e.id !== graphic.id,
          ) ?? []),
        ],
      };
    }
    if (!old) return slide;
    const items =
      slide.layout === old.layout
        ? old.items.map((e) =>
            e.role === "title"
              ? { ...e, text: s.title }
              : e.role === "body"
                ? { ...e, text: s.body }
                : e,
          )
        : [...slide.items, ...old.items.filter((e) => e.role === "extra")];
    return { ...old, layout: slide.layout, items, notes: slide.notes };
  });
  return deckSchema.parse({
    theme: input.theme ?? prior?.theme ?? "Paper",
    accent:
      input.accent ??
      (input.theme && input.theme !== prior?.theme ? undefined : prior?.accent),
    font: prior?.font,
    slides,
  });
}
export function deckBlock(
  deck: Deck = { theme: "Paper", slides: [makeSlide()] },
  id: string = v7(),
): Block {
  return {
    id,
    type: "codeBlock",
    props: { language: "forma-slides" },
    content: [
      {
        type: "text",
        text: JSON.stringify(deckSchema.parse(deck)),
        styles: {},
      },
    ],
    children: [],
  };
}
export function readDeck(blocks?: Block[]) {
  const b = blocks?.[0];
  if (b?.type !== "codeBlock" || b.props.language !== "forma-slides") return;
  if (blocks?.length !== 1) throw Error("Invalid presentation");
  return deckSchema.parse(
    JSON.parse(
      b.content.map((p) => (p.type === "text" ? p.text : "")).join(""),
    ),
  );
}
export function deckContext(d: Deck) {
  return {
    ...d,
    slides: d.slides.map(({ id, layout, items, notes }) => ({
      id,
      layout,
      title: items.find((e) => e.role === "title")?.text ?? "",
      body: items.find((e) => e.role === "body")?.text ?? "",
      notes,
      extra: items
        .filter((e) => e.role === "extra")
        .map((e) => e.diagram || e.text || e.type),
    })),
  };
}
export function requestsDeck(text: string) {
  const s = text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  return (
    /^(?:(?:please|por favor|voce pode|pode|can you|could you)[, ]+)*(?:crie|cria|criar|faca|faz|monte|monta|gere|gera|quero|preciso de|atualize|edite|prepare|transforme|converta|create|build|make|generate|update|edit|turn|convert|i need)\b[^.!?\n]{0,140}\b(?:apresentacao|slides?|powerpoint|pptx|slide deck|pitch deck|presentation|slideshow)\b/.test(
      s,
    ) &&
    !/\b(?:site|website|documento|video|tutorial|article|document) (?:sobre|about|for|para)\b/.test(
      s,
    )
  );
}
export const deckGuide =
  "Create an editable presentation. For diagrams, architecture or processes set slide.diagram to valid Mermaid code. Prefer a short flowchart LR with at most six nodes, no directives, one edge per line. Use an empty body for full width or a short caption to its right. Never put Mermaid in body. Return the entire ordered deck, one clear idea per slide, short title, body as plain text with newlines and • bullets, optional speaker notes. Choose a coherent theme matching the requested style. Paper editorial, Midnight technology, Studio creative, Forest organic, Signal warm, Mono minimal. Art direct the sequence. Start with a cover using a short headline and one subtitle. Use takeaway headlines, not generic section labels. Alternate layouts to match content. Use steps for 2–4 short stages or pillars, one per line without numbering. Use metrics for 2–4 sourced figures, each line formatted as value | short explanation. Use split for a bold claim opposite a brief explanation, list for 2–5 concise • bullets, quote for an actual quotation with attribution or a closing statement. Avoid repetitive lists, Markdown formatting and filler. Keep titles under 55 characters and slides under 40 words where possible. Put supporting detail in the speaker notes. Preserve the user's language. On update reuse exact IDs for all retained slides. Omit IDs on new slides. Never invent facts or numbers.";

// Merge independent field edits by object identity, including reordered slides.
export function mergeDeck(
  base: Deck,
  local: Deck,
  remote: Deck,
): Deck | undefined {
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  function merge(a: any, b: any, c: any): any {
    if (same(a, b)) return c;
    if (same(a, c) || same(b, c)) return b;
    if ([a, b, c].every(Array.isArray)) {
      const order = (rows: any[]) => rows.map((e) => e.id);
      const keys = same(order(a), order(b))
        ? order(c)
        : [...new Set([...order(b), ...order(c)])];
      return keys
        .map((id) =>
          merge(
            ...([a, b, c].map((xs) => xs.find((v: any) => v.id === id)) as [
              any,
              any,
              any,
            ]),
          ),
        )
        .filter(Boolean);
    }
    if (
      [a, b, c].every((v) => v && typeof v === "object" && !Array.isArray(v))
    ) {
      const keys = new Set([
        ...Object.keys(a),
        ...Object.keys(b),
        ...Object.keys(c),
      ]);
      return Object.fromEntries(
        [...keys].map((k) => [k, merge(a[k], b[k], c[k])]),
      );
    }
    throw Error("Conflict");
  }
  try {
    return deckSchema.parse(merge(base, local, remote));
  } catch {
    return undefined;
  }
}
