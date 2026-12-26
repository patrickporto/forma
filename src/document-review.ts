import type { Block } from "@blocknote/core";

function inline(items: any[]): string {
  return items
    .map((item) =>
      item.type === "link" ? inline(item.content) : (item.text ?? ""),
    )
    .join("");
}
export function paragraph(b: Block): string {
  if (b.type === "table")
    return b.content.rows
      .map((r) =>
        r.cells
          .map((c) => inline(Array.isArray(c) ? c : c.content))
          .join(" | "),
      )
      .join("\n");
  return Array.isArray(b.content) ? inline(b.content) : "";
}
export function excerpt(b: Block): string {
  return [paragraph(b), ...b.children.map(excerpt)].join("\n");
}
export type Change = {
  before?: Block;
  after?: Block;
  position?: number;
  order?: string[];
};
export function compareBlocks(current: Block[], desired: Block[]): Change[] {
  const changes: Change[] = [];
  const positions = new Map(current.map((b, i) => [b.id, i]));
  const text = new Map<string, number>();
  current.forEach((b, i) => {
    const key = excerpt(b);
    if (key) text.set(key, text.has(key) ? -1 : i);
  });
  const order = desired.map((b) => b.id);
  let i = 0,
    j = 0;
  function gap(end: number, limit: number) {
    while (i < end || j < limit) {
      const before = i < end ? current[i++] : undefined;
      const position = j;
      const after = j < limit ? desired[j++] : undefined;
      if (before && after) order[position] = before.id;
      if (
        !before ||
        !after ||
        JSON.stringify({ ...before, id: null }) !==
          JSON.stringify({ ...after, id: null })
      )
        changes.push({ before, after, position, order });
    }
  }
  for (let k = 0; k < desired.length; k++) {
    const anchor =
      positions.get(desired[k].id) ?? text.get(excerpt(desired[k])) ?? -1;
    if (anchor < i) continue;
    gap(anchor, k);
    gap(anchor + 1, k + 1);
  }
  gap(current.length, desired.length);
  return changes;
}
