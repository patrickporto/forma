import { fluxTable } from "./table-data";
import type { ChartData, Cell } from "./chart-data";

export type Source = {
  path: string;
  url: string;
  args: Record<string, unknown>;
  properties: Record<string, any>;
};
export type Pagination = {
  key: string;
  kind: "cursor" | "offset" | "page";
  size: number;
  start: number;
};
export type SourcePage = {
  table: ChartData;
  pagination: Pagination;
  next?: number | string;
  total?: number;
  fields: string[];
};
const integer = (v: unknown): v is number =>
  Number.isSafeInteger(v) && Number(v) >= 0;
export function controls({ properties: p }: Source) {
  const names = [
    "search",
    "q",
    "query",
    "status",
    "priority",
    "label",
    "assignee",
    "project",
    "category",
    "sortBy",
    "sort_by",
    "sort",
    "orderBy",
    "order_by",
    "direction",
    "sortOrder",
    "sort_order",
    "order",
    "sortDirection",
    "sort_direction",
    "sortDir",
    "sort_dir",
  ];
  return Object.fromEntries(
    names
      .filter((k) => p[k]?.type === "string" && !p[k].format)
      .map((k) => [
        k,
        Array.isArray(p[k].enum)
          ? p[k].enum.filter((s: unknown) => typeof s === "string")
          : [],
      ]),
  ) as Record<string, string[]>;
}
export function parsePage(
  raw: string,
  source: Source,
  prior?: Pick<SourcePage, "pagination" | "fields" | "table">,
): SourcePage | undefined {
  try {
    const payload = JSON.parse(raw),
      { args, properties: p, path } = source;
    const body =
      payload.data &&
      !Array.isArray(payload.data) &&
      typeof payload.data === "object"
        ? payload.data
        : payload;
    const records = Array.isArray(payload)
      ? payload
      : [
          body.data,
          body.items,
          body.results,
          body.records,
          body.rows,
          body.cards,
        ].find(Array.isArray);
    if (
      !records ||
      records.length > 500 ||
      !records.every(
        (x: any) => x && typeof x === "object" && !Array.isArray(x),
      )
    )
      return;
    const meta = {
      ...payload,
      ...body,
      ...payload.meta,
      ...body.meta,
      ...payload.pagination,
      ...body.pagination,
      ...body.pageInfo,
    };
    const cursor =
      meta.nextCursor ??
      meta.next_cursor ??
      meta.nextPageToken ??
      meta.next_page_token ??
      meta.continuationToken ??
      meta.endCursor;
    const more = meta.hasMore ?? meta.has_more ?? meta.hasNextPage;
    const total = [meta.total, meta.totalCount, meta.total_count].find(integer);
    const cursorKey = [
      "cursor",
      "pageToken",
      "page_token",
      "after",
      "continuationToken",
    ].find((k) => p[k]);
    const key =
      prior?.pagination.key ??
      (cursorKey && (cursor != null || (!p.offset && !p.page))
        ? cursorKey
        : p.offset
          ? "offset"
          : p.page
            ? "page"
            : undefined);
    if (!key) return;
    const kind =
      key === "page" ? "page" : key === "offset" ? "offset" : "cursor";
    const size =
      ([
        args.limit,
        args.pageSize,
        args.page_size,
        args.perPage,
        args.per_page,
        meta.limit,
        meta.pageSize,
        meta.page_size,
        meta.perPage,
        p.limit?.default,
        p.pageSize?.default,
        prior?.pagination.size,
        records.length,
      ].find((n) => integer(n) && n > 0) as number) || 1;
    const start =
      kind === "page"
        ? p.page?.minimum === 0 || p.page?.default === 0 || args.page === 0
          ? 0
          : (prior?.pagination.start ?? 1)
        : 0;
    const current = Number(args[key] ?? meta[key] ?? start);
    const end =
      (kind === "page"
        ? (current - start) * size
        : kind === "offset"
          ? current
          : 0) + records.length;
    let next: number | string | undefined;
    if (more !== false) {
      if (kind === "cursor") {
        if ((typeof cursor === "string" && cursor.length) || integer(cursor))
          next = cursor;
      } else {
        const explicit =
          kind === "page"
            ? (meta.nextPage ?? meta.next_page)
            : (meta.nextOffset ?? meta.next_offset);
        const pages = meta.totalPages ?? meta.total_pages;
        const hasNext =
          more === true ||
          (integer(total)
            ? end < total
            : kind === "page" && integer(pages)
              ? current - start + 1 < pages
              : records.length >= size &&
                [
                  args.limit,
                  args.pageSize,
                  args.page_size,
                  args.perPage,
                  args.per_page,
                  meta.limit,
                  meta.pageSize,
                  meta.page_size,
                  meta.perPage,
                  p.limit?.default,
                  p.pageSize?.default,
                ].some(integer));
        if (integer(explicit)) next = explicit;
        else if (
          hasNext &&
          records.length &&
          !(kind === "page"
            ? meta.nextPage === null || meta.next_page === null
            : meta.nextOffset === null || meta.next_offset === null)
        )
          next = current + (kind === "page" ? 1 : records.length);
      }
    }
    if (
      next !== undefined &&
      (next === args[key] || (kind !== "cursor" && Number(next) <= current))
    )
      throw Error("Repeated page");
    const flux = path.endsWith("/flux_list_cards");
    const fields: string[] =
      prior?.fields ??
      (flux
        ? []
        : [
            ...new Set<string>(
              records.flatMap((r: any) =>
                Object.keys(r).filter(
                  (k) => typeof r[k] !== "object" || r[k] === null,
                ),
              ),
            ),
          ].slice(0, 12));
    const table = flux
      ? fluxTable(raw, path)
      : fields.length
        ? {
            title: path.split("/")[1].replaceAll("_", " "),
            kind: "table" as const,
            source: path,
            columns: fields,
            rows: records.map((r: any) =>
              fields.map((k): Cell => {
                const v = r[k];
                return typeof v === "number"
                  ? v
                  : typeof v === "string" || typeof v === "boolean"
                    ? String(v).slice(0, 4000)
                    : null;
              }),
            ),
          }
        : undefined;
    if (!table && (!prior || records.length)) return;
    const result = table ?? { ...prior!.table, rows: [] };
    delete result.insight;
    if (prior) result.columns = prior.table.columns;
    return {
      table: result,
      pagination: { key, kind, size, start },
      next,
      total,
      fields,
    };
  } catch {
    return;
  }
}
