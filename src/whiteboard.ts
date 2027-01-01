import { spaceBoxes } from "./board-layout";
import { z } from "zod";
import { v7 } from "uuid";
import type { Block } from "@blocknote/core";

const id = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((x) => !(x in Object.prototype));
const coordinate = z.number().finite().min(-1e6).max(1e6);
const shape = z
  .object({
    id,
    type: z.enum([
      "rectangle",
      "ellipse",
      "diamond",
      "line",
      "arrow",
      "text",
      "freedraw",
      "image",
      "frame",
      "embeddable",
    ]),
    x: coordinate,
    y: coordinate,
    width: coordinate,
    height: coordinate,
    isDeleted: z.boolean().optional(),
    locked: z.boolean().optional(),
    containerId: id.nullable().optional(),
    frameId: id.nullable().optional(),
    name: z.string().nullable().optional(),
    backgroundColor: z.string().optional(),
    startBinding: z.unknown().optional(),
    endBinding: z.unknown().optional(),
    text: z.string().max(50000).optional(),
    link: z.string().nullable().optional(),
    version: z.number().int().nonnegative().optional(),
  })
  .passthrough()
  .transform((e) => ({
    ...e,
    link: e.link && /^https?:\/\//i.test(e.link) ? e.link : null,
  }));
const file = z.object({
  id,
  mimeType: z.enum([
    "image/png",
    "image/webp",
    "image/jpeg",
    "image/gif",
    "image/svg+xml",
    "image/avif",
  ]),
  dataURL: z
    .string()
    .regex(/^data:image\/(png|webp|jpeg|gif|svg\+xml|avif);base64,[\w+/=\s]+$/),
  created: z.number(),
});
export const boardSchema = z
  .object({
    elements: z.array(shape).max(3000),
    files: z.record(id, file),
    background: z.string().regex(/^#[\da-f]{3,8}$/i),
  })
  .refine(
    (b) =>
      new Set(b.elements.map((e) => e.id)).size === b.elements.length &&
      JSON.stringify(b).length <= 3500000,
  );
export type Board = z.infer<typeof boardSchema>;
export const emptyBoard: Board = {
  elements: [],
  files: {},
  background: "#ffffff",
};
export function boardBlock(
  board: Board = emptyBoard,
  key: string = v7(),
): Block {
  return {
    id: key,
    type: "codeBlock",
    props: { language: "forma-whiteboard" },
    content: [
      {
        type: "text",
        text: JSON.stringify(boardSchema.parse(board)),
        styles: {},
      },
    ],
    children: [],
  };
}
export function readBoard(blocks?: Block[]) {
  const b = blocks?.[0];
  if (b?.type !== "codeBlock" || b.props.language !== "forma-whiteboard")
    return;
  if (blocks?.length !== 1) throw Error("Invalid whiteboard");
  return boardSchema.parse(
    JSON.parse(
      b.content.map((c) => (c.type === "text" ? c.text : "")).join(""),
    ),
  );
}
export function boardContext(board: Board) {
  return board.elements.map(
    ({
      id,
      type,
      x,
      y,
      width,
      height,
      text,
      containerId,
      frameId,
      name,
      backgroundColor,
      startBinding,
      endBinding,
    }) => ({
      id,
      type,
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height),
      text: text?.slice(0, 1500),
      containerId,
      frameId,
      name,
      backgroundColor,
      startBinding,
      endBinding,
    }),
  );
}
export function requestsBoard(text: string) {
  const s = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  return (
    /^(?:(?:please|por favor|voce pode|pode|can you|could you)[, ]+)*(?:crie|cria|criar|faca|faz|monte|monta|gere|gera|quero|preciso de|atualize|edite|desenhe|organize|mapeie|draw|map|start|create|build|make|generate|update|edit|i need|put)\b[^.!?\n]{0,120}\b(?:whiteboards?|quadro branco|lousa digital)\b/.test(
      s,
    ) &&
    !/^.*\b(?:site|website|documento|document|tutorial|video|imagem|image|script|planilha)\b.*\b(?:sobre|from|a partir|about|of|do|da)\b/.test(
      s,
    )
  );
}
const node = z.object({
  id,
  type: z.enum(["note", "rectangle", "diamond", "ellipse", "text", "frame"]),
  text: z.string().max(1500),
  x: coordinate,
  y: coordinate,
  width: z.number().min(40).max(8000).optional(),
  height: z.number().min(24).max(8000).optional(),
  color: z
    .enum(["yellow", "green", "blue", "pink", "violet", "white"])
    .optional(),
  frame: id.optional(),
});
export const boardInput = z.object({
  title: z.string().trim().min(1).max(180),
  action: z.enum(["create", "update"]),
  nodes: z.array(node).max(200),
  arrows: z
    .array(z.object({ from: id, to: id }))
    .max(300)
    .optional(),
  remove: z.array(id).max(300).optional(),
});
export const boardGuide =
  "Create or update an editable whiteboard. Use short unique node IDs, labels in the user's language and explicit x,y in pixels. Default notes are 220x120. Space columns by 310 and rows by 210. Use frame for sections (give width and height), group nodes with frame ID, and arrows from/to IDs for flows. On updates return only changed/new nodes, reuse IDs, explicitly remove unwanted IDs. Never repeat unchanged objects. Preserve user sketches.";
const fills = {
  yellow: "#ffec99",
  blue: "#a5d8ff",
  green: "#b2f2bb",
  pink: "#fcc2d7",
  violet: "#d0bfff",
  white: "#ffffff",
};
export function applyBoard(
  input: z.infer<typeof boardInput>,
  base: Board = emptyBoard,
  repair = false,
) {
  const items = new Map<string, Board["elements"][number]>(
    base.elements.map((e) => [e.id, { ...e }]),
  );
  const deleted = new Set(input.remove);
  for (const e of items.values()) {
    if (
      deleted.has(String(e.containerId)) ||
      [e.startBinding, e.endBinding].some(
        (b) => b && deleted.has((b as { elementId: string }).elementId),
      )
    )
      deleted.add(e.id);
  }
  for (const key of deleted) items.delete(key);
  function put(key: string, props: Record<string, unknown>) {
    const prev = items.get(key);
    const next = shape.parse({
      angle: 0,
      strokeColor: "#263342",
      strokeWidth: 2,
      strokeStyle: "solid",
      fillStyle: "solid",
      roughness: 0,
      opacity: 100,
      groupIds: [],
      frameId: null,
      roundness: null,
      backgroundColor: "transparent",
      boundElements: [],
      isDeleted: false,
      locked: false,
      seed: Math.floor(Math.random() * 1e8),
      ...prev,
      ...props,
      id: key,
      version: (prev?.version ?? 0) + 1,
      versionNonce: Math.floor(Math.random() * 1e8),
      updated: Date.now(),
    });
    items.set(key, next);
    return next;
  }
  for (const n of input.nodes) {
    const prev = items.get(n.id);
    if (
      prev &&
      ["freedraw", "image", "line", "arrow", "embeddable"].includes(prev.type)
    )
      throw Error("Reserved object ID");
    const width = n.width ?? prev?.width ?? 220;
    const span = n.type === "diamond" ? 0.5 : n.type === "ellipse" ? 0.7 : 1;
    const capacity = Math.max(1, Math.floor((width * span - 20) / 11));
    const lines: string[] = [];
    for (const line of n.text.split("\n")) {
      let current = "";
      for (const word of line
        .split(" ")
        .flatMap(
          (w) => w.match(new RegExp(".{1," + capacity + "}", "gu")) ?? [""],
        )) {
        if (current && current.length + word.length + 1 > capacity) {
          lines.push(current);
          current = "";
        }
        current += (current ? " " : "") + word;
      }
      lines.push(current);
    }
    const h = lines.length * 25;
    const height = Math.max((h + 24) / span, n.height ?? prev?.height ?? 120);
    const pos = {
      x: n.x,
      y: n.y,
      width,
      height,
      frameId: n.frame ?? prev?.frameId ?? null,
    };
    const label = {
      type: "text",
      text: lines.join("\n"),
      originalText: n.text,
      fontFamily: 2,
      fontSize: 20,
      lineHeight: 1.25,
      textAlign: "center",
      verticalAlign: "middle",
      autoResize: false,
    };
    if (n.type === "text") {
      put(n.id, { ...pos, ...label, height: h });
      continue;
    }
    if (n.type === "frame") {
      put(n.id, { ...pos, type: "frame", name: n.text, frameId: null });
      continue;
    }
    const labelId =
      base.elements.find((e) => e.containerId === n.id)?.id ?? v7();
    put(n.id, {
      ...pos,
      type: n.type === "note" ? "rectangle" : n.type,
      roundness: { type: 3 },
      backgroundColor:
        fills[n.color ?? (n.type === "note" ? "yellow" : "blue")],
      strokeColor: n.type === "note" ? "transparent" : "#364152",
      boundElements: [{ type: "text", id: labelId }],
    });
    put(labelId, {
      ...pos,
      ...label,
      x: n.x + (width - width * span) / 2 + 10,
      y: n.y + (height - h) / 2,
      width: Math.max(1, width * span - 20),
      height: h,
      containerId: n.id,
    });
  }
  const changed = new Set(input.nodes.map((n) => n.id));
  const moved = spaceBoxes(items, changed, repair);
  for (const key of moved) put(key, {});
  const links: { from: string; to: string; existing?: string }[] = [
    ...(input.arrows ?? []),
  ];
  for (const arrow of items.values()) {
    if (arrow.type !== "arrow") continue;
    const from = (arrow.startBinding as { elementId?: string })?.elementId;
    const to = (arrow.endBinding as { elementId?: string })?.elementId;
    if (!from || !to || !items.has(from) || !items.has(to)) continue;
    const repeated = links.find(
      (e) => e.from === from && e.to === to && !e.existing,
    );
    if (repeated) repeated.existing = arrow.id;
    else if ([from, to].some((id) => changed.has(id) || moved.has(id)))
      links.push({ from, to, existing: arrow.id });
  }
  for (const { from, to, existing } of links) {
    const a = items.get(from),
      b = items.get(to);
    if (!a || !b || a === b) throw Error("Invalid whiteboard connection");
    const dx = b.x + b.width / 2 - a.x - a.width / 2,
      dy = b.y + b.height / 2 - a.y - a.height / 2;
    const edge = (e: typeof a) =>
      1 /
      Math.max(
        Math.abs(dx) / (e.width / 2 + 6),
        Math.abs(dy) / (e.height / 2 + 6),
      );
    if (!dx && !dy) continue;
    const x = a.x + a.width / 2 + dx * edge(a),
      y = a.y + a.height / 2 + dy * edge(a);
    const w = b.x + b.width / 2 - dx * edge(b) - x,
      h = b.y + b.height / 2 - dy * edge(b) - y;
    const bind = (elementId: string) => ({
      elementId,
      focus: 0,
      gap: 6,
      fixedPoint: null,
    });
    put(existing ?? v7(), {
      type: "arrow",
      x,
      y,
      width: Math.abs(w),
      height: Math.abs(h),
      points: [
        [0, 0],
        [w, h],
      ],
      startBinding: bind(from),
      endBinding: bind(to),
      startArrowhead: null,
      endArrowhead: "arrow",
      elbowed: false,
    });
  }
  const bindings = new Map<string, { id: string; type: string }[]>();
  for (const e of items.values()) {
    if (e.frameId && !items.has(String(e.frameId))) e.frameId = null;
    for (const parent of [
      e.containerId,
      ...[e.startBinding, e.endBinding].map(
        (b) => (b as { elementId?: string } | null)?.elementId,
      ),
    ])
      if (typeof parent === "string")
        bindings.set(parent, [
          ...(bindings.get(parent) ?? []),
          { id: e.id, type: e.type },
        ]);
  }
  return boardSchema.parse({
    ...base,
    elements: Array.from(items.values(), (e) => ({
      ...e,
      boundElements: bindings.get(e.id) ?? [],
    })),
  });
}

export function tidyBoard(board: Board) {
  return applyBoard(
    { action: "update", title: "Arrange", nodes: [] },
    board,
    true,
  );
}
