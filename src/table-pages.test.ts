import { test, expect } from "bun:test";
import { parsePage, controls, type Source } from "./table-pages";
const source: Source = {
  path: "me:catalog/find",
  url: "https://example.org/mcp",
  args: {},
  properties: {
    limit: { type: "integer" },
    offset: { type: "integer" },
    sortBy: { type: "string", enum: ["title"] },
    internal: { type: "string" },
  },
};
test("offset pages preserve column order, stop at total and allow empty results", () => {
  const first = parsePage(
    JSON.stringify({
      items: [{ id: 1, title: "A" }],
      pagination: { total: 2 },
    }),
    source,
  )!;
  expect(first.next).toBe(1);
  const next = { ...source, args: { offset: 1 } };
  const end = parsePage(
    JSON.stringify({ items: [{ title: "B", id: 2 }], total: 2 }),
    next,
    first,
  )!;
  expect(end.table.rows).toEqual([[2, "B"]]);
  expect(end.next).toBeUndefined();
  expect(parsePage('{"items":[]}', next, first)?.table.rows).toEqual([]);
  expect(controls(source)).toEqual({ sortBy: ["title"] });
});
test("page numbers support both origins and explicit continuation metadata", () => {
  for (const start of [0, 1]) {
    const src = {
      ...source,
      properties: { page: { minimum: start } },
      args: { page: start },
    };
    expect(parsePage('{"results":[{"a":1}],"totalPages":2}', src)?.next).toBe(
      start + 1,
    );
    expect(
      parsePage('{"results":[{"a":1}],"hasMore":false}', src)?.next,
    ).toBeUndefined();
  }
});
test("cursor results project Flux fields and reject repeated cursors", () => {
  const src = {
    ...source,
    path: "me:flux/flux_list_cards",
    properties: { cursor: { type: "string" } },
  };
  const raw = JSON.stringify({
    data: [{ title: "Example", key: "F-1" }],
    nextCursor: "abc",
  });
  const first = parsePage(raw, src)!;
  expect(first.next).toBe("abc");
  expect(first.table.rows[0].at(-1)).toBe("F-1");
  expect(
    parsePage(raw, { ...src, args: { cursor: "abc" } }, first),
  ).toBeUndefined();
});
