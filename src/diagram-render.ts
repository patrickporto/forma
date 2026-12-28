import ELK, { type ElkNode } from "elkjs/lib/elk-api";
import DOMPurify from "dompurify";
import icons from "./diagram-icons.json";
import {
  parseFlow,
  normalizeDiagram,
  type Graph,
  type Drawing,
} from "./diagram";
let engine: InstanceType<typeof ELK> | undefined;
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const aliases: Record<string, string> = {
  "azure-icon": "azure",
  "google-cloud": "google cloud|gcp",
  "nodejs-icon": "node.js|nodejs",
  "github-icon": "github",
  postgresql: "postgres|postgresql",
  "aws-s3": "s3",
  "aws-sqs": "sqs",
  "aws-lambda": "lambda",
  kubernetes: "kubernetes|k8s",
};
function icon(label: string) {
  const key = Object.keys(icons)
    .sort((a, b) => b.length - a.length)
    .find((k) =>
      new RegExp("\\b(" + (aliases[k] ?? k) + ")\\b", "i").test(label),
    );
  if (!key) return "";
  const i = { width: 256, height: 256, ...icons[key as keyof typeof icons] };
  return (
    '<svg x="-12" y="-12" width="24" height="24" viewBox="0 0 ' +
    i.width +
    " " +
    i.height +
    '">' +
    i.body +
    "</svg>"
  );
}
export async function layout(
  g: Graph,
  elk = (engine ??= new ELK({ workerUrl: "/assets/elk-worker.min.js" })),
): Promise<Drawing> {
  const lines = g.nodes.map((n) =>
    Array.from(n.label.match(/.{1,20}(?:\s+|$)|.{1,20}/gu) ?? [n.label], (s) =>
      s.trim(),
    ),
  );
  const graph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": { LR: "RIGHT", RL: "LEFT", BT: "UP", TD: "DOWN" }[
        g.direction
      ],
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.spacing.nodeNode": "38",
      "elk.layered.spacing.nodeNodeBetweenLayers": "62",
      "elk.padding": "[top=26,left=26,bottom=26,right=26]",
    },
    children: g.nodes.map((n, i) => ({
      id: "n" + n.id,
      width: n.shape === "decision" ? 340 : 230,
      height:
        (lines[i].length * 20 + (icon(n.label) ? 38 : 0) + 44) *
        (n.shape === "decision" ? 1.7 : 1),
    })),
    edges: g.edges.map((e, i) => ({
      id: "e" + i,
      sources: ["n" + e.from],
      targets: ["n" + e.to],
      labels: e.label
        ? [{ text: e.label, width: e.label.length * 9 + 18, height: 26 }]
        : [],
    })),
  };
  const result = await elk.layout(graph);
  const nodes = result.children!.map((c, i) => ({
    ...g.nodes[i],
    lines: lines[i],
    x: c.x!,
    y: c.y!,
    width: c.width!,
    height: c.height!,
  }));
  const edges = result.edges!.map((edge, i) => {
    const s = edge.sections?.[0],
      l = edge.labels?.[0];
    if (!s) throw Error("No route");
    return {
      ...g.edges[i],
      points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint],
      caption: l ? { x: l.x! + l.width! / 2, y: l.y! + 13 } : undefined,
    };
  });
  for (const [i, n] of nodes.entries())
    if (
      !Number.isFinite(n.x + n.y) ||
      nodes
        .slice(i + 1)
        .some(
          (m) =>
            n.x < m.x + m.width &&
            m.x < n.x + n.width &&
            n.y < m.y + m.height &&
            m.y < n.y + n.height,
        )
    )
      throw Error("Invalid layout");
  return { nodes, edges, width: result.width!, height: result.height! };
}
export function draw(d: Drawing) {
  const { width: w, height: h } = d;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial,sans-serif" text-anchor="middle"><defs><marker id="tip" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#64748b"/></marker></defs><rect width="100%" height="100%" rx="14" fill="#fafbfc"/>` +
    d.edges
      .map(
        (e) =>
          `<polyline points="${e.points.map((p) => p.x + "," + p.y).join(" ")}" stroke="#64748b" stroke-width="1.7" stroke-linejoin="round" fill="none" marker-end="url(#tip)"/>` +
          (e.caption
            ? `<text x="${e.caption.x}" y="${e.caption.y + 5}" font-size="14" fill="#475569" stroke="#fafbfc" stroke-width="6" paint-order="stroke">${esc(e.label ?? "")}</text>`
            : ""),
      )
      .join("") +
    d.nodes
      .map((n) => {
        const x = n.width / 2,
          y = n.height / 2,
          symbol = icon(n.label);
        return (
          `<g transform="translate(${n.x + x} ${n.y + y})">` +
          (n.shape === "decision"
            ? `<path d="M0 -${y}L${x} 0L0 ${y}L-${x} 0Z" fill="#fff6dc" stroke="#cc9b42"/>`
            : `<rect x="-${x}" y="-${y}" width="${n.width}" height="${n.height}" rx="${n.shape === "round" ? y : 13}" fill="${symbol ? "white" : "#edf3ff"}" stroke="#99b0d5"/>`) +
          (symbol
            ? `<g transform="translate(0 ${-n.lines.length * 10 - 5})">${symbol}</g>`
            : "") +
          n.lines
            .map(
              (line, i) =>
                `<text fill="#162c46" font-size="16" font-weight="600" y="${(i - (n.lines.length - 1) / 2) * 20 + 6 + (symbol ? 18 : 0)}" ${line.length > 16 ? 'textLength="183" lengthAdjust="spacingAndGlyphs"' : ""}>${esc(line)}</text>`,
            )
            .join("") +
          "</g>"
        );
      })
      .join("") +
    "</svg>"
  );
}
async function sandbox(code: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.sandbox.add("allow-scripts");
    frame.style.cssText =
      "position:fixed;left:-10000px;width:1200px;height:800px;visibility:hidden";
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      frame.remove();
    };
    const timer = setTimeout(() => {
      stop();
      reject(Error("Timeout"));
    }, 16000);
    function receive(e: MessageEvent) {
      if (e.source !== frame.contentWindow) return;
      stop();
      if (typeof e.data?.svg !== "string")
        return reject(Error("Invalid Mermaid"));
      let svg = DOMPurify.sanitize(e.data.svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ["foreignObject", "a", "image", "animate", "set", "use"],
      });
      if (
        !svg.includes("<svg") ||
        /@import|url\(\s*['"]?(?!#)[a-z]+:/i.test(svg)
      )
        return reject(Error("Invalid SVG"));
      const box = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/i);
      if (box)
        svg = svg.replace(
          /^<svg[^>]*>/,
          (tag) =>
            tag.replace(/\s(?:width|height|style)="[^"]*"/g, "").slice(0, -1) +
            ` width="${box[3]}" height="${box[4]}">`,
        );
      resolve(svg);
    }
    window.addEventListener("message", receive);
    frame.onload = () => frame.contentWindow?.postMessage(code, "*");
    frame.src = "/diagram-frame";
    document.body.append(frame);
  });
}
export type Rendered = {
  svg: string;
  drawing?: Drawing;
  code: string;
  src: string;
};
const cache = new Map<string, Promise<Rendered>>();
export function renderDiagram(raw: string): Promise<Rendered> {
  const code = normalizeDiagram(raw);
  if (!code || code.length > 16000)
    return Promise.reject(Error("Invalid diagram"));
  const prior = cache.get(code);
  if (prior) return prior;
  const task = (async () => {
    const g = parseFlow(code);
    const drawing = g ? await layout(g) : undefined;
    let svg: string;
    try {
      svg = drawing ? draw(drawing) : await sandbox(code);
    } catch {
      const fixed = code
        .replace(/^(\s*\w+\s*\[[^\]\n]+)$/gm, "$1]")
        .replace(/--+>\s*$/gm, "");
      if (fixed === code) throw Error("Invalid diagram");
      return await renderDiagram(fixed);
    }
    return {
      svg,
      drawing,
      code,
      src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
    };
  })();
  if (cache.size >= 32) cache.delete(cache.keys().next().value!);
  cache.set(code, task);
  task.catch(() => cache.delete(code));
  return task;
}
export async function diagramPNG(result: Rendered) {
  const img = new Image();
  img.src = result.src;
  await img.decode();
  const c = document.createElement("canvas"),
    scale = Math.min(3, 4096 / Math.max(img.width, img.height));
  c.width = img.width * scale;
  c.height = img.height * scale;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
