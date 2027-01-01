import type { Board } from "./whiteboard";
type Box = Board["elements"][number];
const gap = 28;

// Resolve overlaps after measuring labels. Unedited objects are obstacles, not candidates.
export function spaceBoxes(
  items: Map<string, Box>,
  changed: Set<string>,
  repair: boolean,
) {
  const all = [...items.values()];
  const boxes = all.filter(
    (e) =>
      !e.containerId &&
      !e.isDeleted &&
      ["rectangle", "diamond", "ellipse", "text", "frame", "image"].includes(
        e.type,
      ),
  );
  const frames = boxes.filter((e) => e.type === "frame");
  const moved = new Set<string>();
  const mutable = (e: Box) => !e.locked && (repair || changed.has(e.id));
  function shift(e: Box, dx: number, dy: number) {
    if (!dx && !dy) return;
    e.x += dx;
    e.y += dy;
    moved.add(e.id);
  }
  function arrange(group: Box[], left = -Infinity, top = -Infinity) {
    const fixed = group.filter((e) => !mutable(e));
    const pending = group
      .filter(mutable)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    for (const e of pending) {
      const x = Math.max(left, e.x);
      let y = Math.max(top, e.y);
      const blockers = fixed
        .filter((b) => x < b.x + b.width + gap && x + e.width + gap > b.x)
        .sort((a, b) => a.y - b.y);
      for (const b of blockers) {
        const margin = b.type === "frame" || e.type === "frame" ? 56 : gap;
        if (y < b.y + b.height + margin && y + e.height + margin > b.y)
          y = b.y + b.height + margin;
      }
      shift(e, x - e.x, y - e.y);
      fixed.push(e);
    }
  }
  for (const f of frames) {
    const children = boxes.filter((e) => e.frameId === f.id);
    if (
      !children.length ||
      (!repair && !changed.has(f.id) && !children.some(mutable))
    )
      continue;
    arrange(children, f.x + 24, f.y + 32);
    if (!f.locked) {
      const w = Math.max(
        f.width,
        ...children.map((e) => e.x + e.width - f.x + 24),
      );
      const h = Math.max(
        f.height,
        ...children.map((e) => e.y + e.height - f.y + 24),
      );
      if (w !== f.width || h !== f.height) {
        f.width = w;
        f.height = h;
        changed.add(f.id);
        moved.add(f.id);
      }
    }
  }
  const starts = new Map(frames.map((f) => [f.id, { x: f.x, y: f.y }]));
  arrange(boxes.filter((e) => !e.frameId || !starts.has(e.frameId)));
  for (const e of all) {
    if (!e.frameId || e.containerId || e.type === "arrow") continue;
    const start = starts.get(e.frameId),
      f = items.get(e.frameId);
    if (start && f) shift(e, f.x - start.x, f.y - start.y);
  }
  for (const e of all) {
    if (!e.containerId || !moved.has(e.containerId)) continue;
    const parent = items.get(e.containerId)!;
    shift(
      e,
      parent.x + (parent.width - e.width) / 2 - e.x,
      parent.y + (parent.height - e.height) / 2 - e.y,
    );
  }
  return moved;
}
