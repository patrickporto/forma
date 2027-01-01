import { z } from "zod";
import { applyBoard, type Board } from "./whiteboard";
import { v7 } from "uuid";
const id = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/)
  .refine((s) => !(s in Object.prototype));
export const graphSchema = z
  .object({
    direction: z.enum(["LR", "TD", "RL", "BT"]).default("LR"),
    nodes: z
      .array(
        z.object({
          id,
          label: z.string().trim().min(1).max(180),
          shape: z.enum(["box", "decision", "round"]).optional(),
        }),
      )
      .min(1)
      .max(100),
    edges: z
      .array(
        z.object({ from: id, to: id, label: z.string().max(80).optional() }),
      )
      .max(180),
  })
  .refine((g) => {
    const ids = new Set(g.nodes.map((n) => n.id));
    return (
      ids.size === g.nodes.length &&
      g.edges.every((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to)
    );
  }, "Check duplicate nodes and missing or circular endpoints");
export type Graph = z.infer<typeof graphSchema>;
export const diagramGuide =
  "For architecture, dependencies, processes and mind maps prefer a flow block with title and graph {direction, nodes:[{id,label,shape}],edges:[{from,to,label}]}. Allowed shapes: box, round, decision. Each endpoint must match a unique node ID. Use diagram blocks for other Mermaid formats. When using Mermaid flow syntax use a concise title and code starting flowchart LR or TD, one declaration per line: A[Client] --> B[API], B -->|valid| C{Ready?}. Use stable alphanumeric IDs, short descriptive labels, explicit branches, no styling directives. Use real technology names for service icons. For sequence, ER, class, state and Gantt use the respective Mermaid syntax. Preserve supplied relationships, never invent dependencies. For documents, SQL and code extract entities and relationships before drawing.";
export function normalizeDiagram(raw: string) {
  return raw
    .trim()
    .replace(/^\s*```(?:mermaid)?\s*\n/i, "")
    .replace(/\n```$/, "")
    .replace(
      /^flowchart\s+(TB|TD|LR|RL|BT)\b/i,
      (_, dir) => "flowchart " + dir.toUpperCase(),
    )
    .replace(/^(\s*(?:flowchart|graph))\s*\n/i, "$1 TD\n")
    .replace(/^(\s*(?:flowchart|graph) (?:TD|TB|LR|RL|BT)\b[\s\S]*)$/i, (s) =>
      s.replace(/\s+→\s+/g, " --> ").replace(/\s+->\s+/g, " --> "),
    );
}
export function parseFlow(raw: string): Graph | undefined {
  const lines = normalizeDiagram(raw)
    .split(/[;\n]/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("%%"));
  const dir = lines
    .shift()
    ?.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)$/i)?.[1]
    .toUpperCase();
  if (!dir) return;
  const nodes = new Map<string, Graph["nodes"][number]>(),
    edges: Graph["edges"] = [];
  for (let line of lines) {
    let from = "",
      label = "";
    while (line) {
      const hit = line.match(
        /^([a-zA-Z][\w-]*?)(?=\s|\[|\{|\(|-->|$)(?:\[([^\[\]]+)\]|\{([^{}]+)\}|\(([^()]+)\))?/,
      );
      if (!hit) return;
      const [, key, box, decision, round] = hit;
      const text = box ?? decision ?? round;
      if (!nodes.has(key) || text)
        nodes.set(key, {
          id: key,
          label: (text ?? key)
            .replace(/^"(.*)"$/, "$1")
            .replace(/<br\s*\/?>/gi, " "),
          shape: decision ? "decision" : round ? "round" : "box",
        });
      if (from) edges.push({ from, to: key, label });
      from = key;
      line = line.slice(hit[0].length).trim();
      if (!line) break;
      const arrow = line.match(/^-->\s*(?:\|([^|]*)\|)?\s*/);
      if (!arrow) return;
      label = arrow[1] ?? "";
      line = line.slice(arrow[0].length).trim();
      if (!line) return;
    }
  }
  return graphSchema.safeParse({
    direction: dir === "TB" ? "TD" : dir,
    nodes: [...nodes.values()],
    edges,
  }).data;
}
const clean = (s: string) =>
  s
    .replace(/[\n\r;\[\]{}()|"<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export function mermaid(g: Graph) {
  return [
    "flowchart " + g.direction,
    ...g.nodes.map((n) => {
      const [a, b] =
        n.shape === "decision" ? "{}" : n.shape === "round" ? "()" : "[]";
      return n.id + a + '"' + (clean(n.label) || n.id) + '"' + b;
    }),
    ...g.edges.map(
      (e) =>
        e.from +
        " -->" +
        (e.label ? "|" + clean(e.label) + "|" : "") +
        " " +
        e.to,
    ),
  ].join("\n");
}
export type Point = { x: number; y: number };
export type Drawing = {
  width: number;
  height: number;
  nodes: (Graph["nodes"][number] &
    Point & { width: number; height: number; lines: string[] })[];
  edges: (Graph["edges"][number] & { points: Point[]; caption?: Point })[];
};
export function boardFromDrawing(d: Drawing, title: string) {
  const ids = new Map(d.nodes.map((n) => [n.id, v7()]));
  const board = applyBoard({
    title,
    action: "create",
    nodes: d.nodes.map((n) => ({
      id: ids.get(n.id)!,
      text: n.label,
      type:
        n.shape === "decision"
          ? "diamond"
          : n.shape === "round"
            ? "ellipse"
            : "rectangle",
      x: n.x * 1.6,
      y: n.y * 1.6,
      width: n.width * 1.6,
      height: n.height * 1.6,
      color: n.shape === "decision" ? "yellow" : "blue",
    })),
    arrows: d.edges.map((e) => ({
      from: ids.get(e.from)!,
      to: ids.get(e.to)!,
    })),
  });
  const resized = new Set(
    d.nodes
      .filter((n) => {
        const box = board.elements.find((e) => e.id === ids.get(n.id))!;
        return (
          box.x !== n.x * 1.6 ||
          box.y !== n.y * 1.6 ||
          box.height !== n.height * 1.6
        );
      })
      .map((n) => n.id),
  );
  const arrows = board.elements.filter((e) => e.type === "arrow");
  d.edges.forEach((edge, i) => {
    const p = edge.points[0],
      a = arrows[i];
    if (!a || !p) return;
    const points = edge.points.map((v) => [
      (v.x - p.x) * 1.6,
      (v.y - p.y) * 1.6,
    ]);
    const extent = (axis: number) =>
      Math.max(...points.map((v) => v[axis])) -
      Math.min(...points.map((v) => v[axis]));
    const rerouted = resized.has(edge.from) || resized.has(edge.to);
    const end = (a as typeof a & { points: number[][] }).points[1];
    if (rerouted) Object.assign(a, { customData: { edgeLabel: edge.label } });
    else
      Object.assign(a, {
        x: p.x * 1.6,
        y: p.y * 1.6,
        width: extent(0),
        height: extent(1),
        points,
        customData: { edgeLabel: edge.label },
      });
    if (edge.label && edge.caption)
      board.elements.push(
        ...applyBoard({
          title,
          action: "create",
          nodes: [
            {
              id: v7(),
              type: "text",
              x: (rerouted ? a.x + end[0] / 2 : edge.caption.x * 1.6) - 100,
              y: (rerouted ? a.y + end[1] / 2 : edge.caption.y * 1.6) - 14,
              width: 200,
              text: edge.label,
            },
          ],
        }).elements,
      );
  });
  return board;
}
export function boardFlow(board: Board) {
  const shapes = board.elements.filter((e) =>
    ["rectangle", "ellipse", "diamond"].includes(e.type),
  );
  const keys = new Map(shapes.map((e, i) => [e.id, "N" + (i + 1)]));
  return mermaid(
    graphSchema.parse({
      direction: "LR",
      nodes: shapes.map((e) => ({
        id: keys.get(e.id),
        label:
          board.elements.find((t) => t.containerId === e.id)?.text ||
          e.name ||
          e.type,
        shape:
          e.type === "diamond"
            ? "decision"
            : e.type === "ellipse"
              ? "round"
              : "box",
      })),
      edges: board.elements.flatMap((e) => {
        if (e.type !== "arrow") return [];
        const from = keys.get((e.startBinding as any)?.elementId),
          to = keys.get((e.endBinding as any)?.elementId);
        return from && to && from !== to
          ? [{ from, to, label: (e as any).customData?.edgeLabel }]
          : [];
      }),
    }),
  );
}
