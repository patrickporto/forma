export const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);
export function combine(
  kind: string,
  base: any[],
  local: any[],
  remote: any[],
) {
  function pick(a: any, b: any, c: any) {
    if (same(a, b)) return c;
    if (same(a, c) || same(b, c)) return b;
    throw Error("Conflict");
  }
  try {
    if (kind === "sheet") {
      return Array.from(
        { length: Math.max(base.length, local.length, remote.length) },
        (_, i) => {
          const [a, b, c] = [base[i] ?? [], local[i] ?? [], remote[i] ?? []];
          return Array.from(
            { length: Math.max(a.length, b.length, c.length) },
            (_, j) => pick(a[j] ?? null, b[j] ?? null, c[j] ?? null),
          );
        },
      );
    }
    const ids = (xs: any[]) => xs.map((x) => x.id);
    const order: string[] = pick(ids(base), ids(local), ids(remote));
    const [a, b, c] = [base, local, remote].map(
      (xs) => new Map(xs.map((x) => [x.id, x])),
    );
    for (const id of a.keys())
      if (!order.includes(id)) pick(a.get(id), b.get(id), c.get(id));
    return order.map((id) => pick(a.get(id), b.get(id), c.get(id)));
  } catch {
    return undefined;
  }
}
