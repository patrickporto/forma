import { themes, fitSize, type Deck, type Slide, type Item } from "./deck";

// All coordinates are in slide points, shared by the canvas, presenter and PPTX.
export function ornaments(deck: Deck, slide: Slide): Item[] {
  const theme = themes[deck.theme],
    accent = deck.accent ?? theme.accent,
    bg = slide.background ?? theme.background;
  const items: Item[] = [];
  function shape(
    x: number,
    y: number,
    w: number,
    h: number,
    color = accent,
    round = false,
  ) {
    items.push({
      type: "shape",
      id: "mark" + items.length,
      x,
      y,
      w,
      h,
      color,
      round,
    });
  }
  if (slide.layout === "blank") return [];
  const mix = (amount: number) =>
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(
          parseInt(bg.slice(i, i + 2), 16) * (1 - amount) +
            parseInt(accent.slice(i, i + 2), 16) * amount,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const clear = (x: number, y: number, w: number, h: number) =>
    !slide.items.some(
      (e) => e.x < x + w && e.x + e.w > x && e.y < y + h && e.y + e.h > y,
    );
  if (slide.layout === "cover" && clear(630, 0, 330, 540)) {
    shape(630, 0, 330, 540, mix(0.12));
    if (deck.theme === "Studio" || deck.theme === "Signal") {
      for (let i = 0; i < 5; i++)
        shape(
          662,
          61 + i * 37,
          266,
          266,
          i === 4 ? accent : mix(0.22 + i * 0.14),
          true,
        );
      shape(725, 272, 140, 140, bg, true);
    } else if (deck.theme === "Midnight" || deck.theme === "Mono") {
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 6; j++) {
          const d = 8 + (24 * (1 + Math.sin(i * 0.72 + j * 0.83))) / 2;
          shape(
            685 + j * 44 - d / 2,
            116 + i * 44 - d / 2,
            d,
            d,
            mix(0.35 + d / 50),
            true,
          );
        }
    } else {
      shape(668, 94, 254, 254, accent, true);
      shape(668, 222, 254, 222, accent);
      shape(707, 158, 176, 176, bg, true);
      shape(707, 246, 176, 198, bg);
      shape(742, 296, 106, 106, accent, true);
    }
  }
  if (slide.layout === "quote") {
    if (clear(430, 48, 100, 52))
      items.push({
        id: "quote",
        type: "text",
        x: 430,
        y: 35,
        w: 100,
        h: 76,
        size: 60,
        bold: true,
        text: "“",
        align: "center",
        color: accent,
      });
  } else if (clear(64, 32, 72, 6)) shape(64, 32, 72, 6);
  if (slide.layout === "split" && clear(448, 68, 2, 394))
    shape(448, 68, 2, 394, mix(0.45));
  return items;
}

// Keep a single editable body. Split it only for display and export.
export function fragments(deck: Deck, slide: Slide, e: Item): Item[] {
  if (e.role !== "body" || !e.text || e.w < 320 || e.h < 120) return [e];
  const lines = e.text
    .trim()
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const columns = slide.layout === "steps" || slide.layout === "metrics";
  if (
    !columns &&
    (slide.layout !== "list" || !lines.every((s) => /^[•*-]\s+/.test(s)))
  )
    return [e];
  if (lines.length < 2 || lines.length > (columns ? 4 : 5)) return [e];
  const accent = deck.accent ?? themes[deck.theme].accent;
  const parts: Item[] = [];
  const width = columns ? (e.w + 24) / lines.length - 24 : e.w;
  const height = columns ? e.h : e.h / lines.length;
  if (width < 130 || height < 38) return [e];
  for (const [i, line] of lines.entries()) {
    const x = e.x + (columns ? i * (width + 24) : 0),
      y = e.y + (columns ? 0 : i * height);
    const raw = line.replace(/^(?:[•*-]|\d+[.)])\s+/, "");
    const metric =
      slide.layout === "metrics"
        ? raw.match(/^(.{1,14}?)\s*(?:\|| — |: )\s*(.+)$/)
        : null;
    if (slide.layout === "metrics" && !metric) return [e];
    const caption = metric?.[1] ?? String(i + 1).padStart(2, "0");
    const offset = columns ? 112 : 0;
    const heading: Item = {
      id: e.id + "-label" + i,
      type: "text",
      x,
      y,
      w: columns ? width : 48,
      h: columns ? 86 : height - 4,
      text: caption,
      size: metric ? 68 : columns ? 54 : 22,
      bold: true,
      color: accent,
    };
    const copy = {
      ...e,
      id: e.id + "-copy" + i,
      x: x + (columns ? 0 : 60),
      y: y + offset,
      w: width - (columns ? 0 : 60),
      h: height - offset - 6,
      text: metric?.[2] ?? raw,
    };
    if (fitSize(copy) < 17 || fitSize(heading) < 16) return [e];
    parts.push(heading, copy);
    if (columns)
      parts.push({
        type: "shape",
        id: e.id + "-rule" + i,
        x,
        y: y + 90,
        w: width,
        h: 2,
        color: accent,
      });
  }
  for (const parity of [0, 1]) {
    const group = parts.filter((p) =>
      p.id.startsWith(e.id + (parity ? "-copy" : "-label")),
    );
    const size = Math.min(...group.map(fitSize));
    for (const item of group) item.size = size;
  }
  return parts;
}
