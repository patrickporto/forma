type ImageEvent = {
  id: string;
  chat: string;
  image?: string | null;
  parent?: string | null;
  variationRoot?: string | null;
  status: string;
};

// Preserve event order, including branches and regenerations of an edit.
export function imageHistories<T extends ImageEvent>(rows: T[]): T[][] {
  const images = new Map<string, T>();
  const links = new Map<string, string>();
  function root(key: string) {
    let top = key;
    while (links.has(top)) top = links.get(top)!;
    if (top !== key) links.set(key, top);
    return top;
  }
  function join(a: string, b: string) {
    const x = root(a),
      y = root(b);
    if (x !== y) links.set(x, y);
  }
  for (const row of rows) {
    if (!row.image || !["done", "artifact"].includes(row.status)) continue;
    const key = row.chat + "/image/" + row.image;
    if (!images.has(key)) images.set(key, row);
    join(row.chat + "/event/" + row.id, key);
    if (row.parent) join(key, row.chat + "/image/" + row.parent);
    if (row.variationRoot) join(key, row.chat + "/event/" + row.variationRoot);
  }
  const groups = new Map<string, T[]>();
  for (const [key, row] of images) {
    const id = root(key);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  return [...groups.values()];
}
