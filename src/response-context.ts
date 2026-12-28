import { z } from "zod";
import { all, one } from "./store";
import { fetchPage } from "./mcp-pages";
import { responseText, type UIResponse } from "./response-text";
import { filterData, sortRows } from "./table-data";
import type { ChartData, Cell } from "./chart-data";
import { readSheet } from "./sheet";

const viewSchema = z.object({
  event: z.string().uuid(),
  block: z.number().int().nonnegative().optional(),
  query: z.string().max(1000),
  filters: z.record(z.string().regex(/^\d+$/), z.string().max(8000)),
  sort: z.object({
    index: z.number().int().min(-1),
    dir: z.union([z.literal(1), z.literal(-1)]),
  }),
  page: z.number().int().min(0).max(499),
  selected: z.number().int().min(0).optional(),
  remote: z.record(z.string(), z.string().max(500)).optional(),
  token: z.string().max(65536).optional(),
});
export const lookupSchema = z.object({
  queries: z
    .array(
      z.object({
        id: z
          .string()
          .max(80)
          .describe("Response ID or artifact document ID from the catalog"),
        version: z.number().int().positive().optional(),
        block: z.number().int().nonnegative().optional(),
        scope: z.enum(["all", "filtered", "page", "selected"]).optional(),
        operation: z
          .enum(["read", "count", "sum", "average", "min", "max"])
          .optional(),
        column: z.string().max(250).optional(),
        search: z.string().max(500).optional(),
        offset: z.number().int().nonnegative().optional(),
      }),
    )
    .min(1)
    .max(4),
});
type Query = z.infer<typeof lookupSchema>["queries"][number];
type View = z.infer<typeof viewSchema>;
type Account = { id: string; admin: number };
export function contextCatalog(chat: string, raw?: string) {
  let view: View | undefined;
  try {
    if (raw) view = viewSchema.parse(JSON.parse(raw));
  } catch {}
  const entries = all(
    `select e.id,e.status, r.doc,r.title,r.version,case when e.status='data' then json_extract(e.body,'$.title') when e.status in ('ui','choices') then substr(e.body,1,180) end as label
 from events e left join revisions r on r.event=e.id and r.chat=e.chat
 where e.chat=? and (e.status in ('data','ui','choices') or r.doc is not null)
 order by e.id=? desc,e.rowid desc limit 24`,
    chat,
    view?.event ?? "",
  );
  if (!entries.some((r) => r.id === view?.event)) view = undefined;
  const catalog = entries.map((r) =>
    r.doc
      ? { id: r.doc, version: r.version, title: r.title }
      : { id: r.id, type: r.status, title: r.label },
  );
  const prompt = catalog.length
    ? JSON.stringify({
        recent: catalog,
        activeView: view && { ...view, token: undefined },
      })
    : "";
  return { prompt, view };
}
export function aggregate(rows: Cell[][], columns: string[], q: Query) {
  const op = q.operation ?? "read";
  if (op === "count") return { count: rows.length };
  if (op === "read")
    return {
      columns,
      rows: rows.slice(q.offset ?? 0, (q.offset ?? 0) + 80),
      count: rows.length,
      offset: q.offset ?? 0,
    };
  const index = columns.findIndex(
    (c) => c.toLowerCase() === q.column?.toLowerCase(),
  );
  if (index < 0) return { error: "Specify a column", columns };
  const nums = rows
    .map((row) => row[index])
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!nums.length) return { error: "No numeric values", columns };
  const sum = nums.reduce((a, b) => a + b, 0);
  return {
    operation: op,
    column: columns[index],
    value:
      op === "sum"
        ? sum
        : op === "average"
          ? sum / nums.length
          : op === "min"
            ? Math.min(...nums)
            : Math.max(...nums),
    numeric: nums.length,
    skipped: rows.length - nums.length,
  };
}
export async function lookup(
  chat: string,
  owner: string,
  user: Account | undefined,
  q: Query,
  view: View | undefined,
  signal: AbortSignal,
) {
  if (q.id === "find") {
    return {
      matches: all(
        `select coalesce(r.doc,e.id) id,r.version,e.status,substr(coalesce(r.title,e.body),1,200) title from events e join chats c on c.id=e.chat left join revisions r on r.event=e.id and r.chat=e.chat where e.chat=? and c.owner=? and (c.expires is null or c.expires>?) and (e.status in ('data','ui','choices') or r.doc is not null) and instr(lower(coalesce(r.title,'')||' '||coalesce(r.body,e.body)),lower(?))>0 order by e.rowid desc limit 20 offset ?`,
        chat,
        owner,
        Date.now(),
        q.search ?? "",
        q.offset ?? 0,
      ),
    };
  }
  const event = one(
    "select e.body,e.status from events e join chats c on c.id=e.chat where e.id=? and e.chat=? and c.owner=? and (c.expires is null or c.expires>?) and e.status in ('data','ui','choices')",
    q.id,
    chat,
    owner,
    Date.now(),
  );
  let data: ChartData | undefined;
  if (view?.event !== q.id) view = undefined;
  if (!event) {
    const rev = one(
      "select r.* from revisions r join chats c on c.id=r.chat where r.chat=? and r.doc=? and c.owner=? and (c.expires is null or c.expires>?) and (? is null or r.version=?) order by r.version desc limit 1",
      chat,
      q.id,
      owner,
      Date.now(),
      q.version ?? null,
      q.version ?? null,
    );
    if (!rev) return { error: "Reference unavailable" };
    const sheet = readSheet(JSON.parse(rev.blocks || "[]"));
    if (!sheet) return excerpt(rev.body || rev.blocks, q, rev.version);
    const { calculate } = await import("./sheet-calc");
    const values = calculate(sheet);
    data = {
      title: rev.title,
      kind: "table",
      columns: sheet[0].map(String),
      rows: sheet.slice(1).map((row, i) =>
        row.map((cell, j) => {
          if (typeof cell === "string" && cell.startsWith("=")) {
            const result = values[i + 1]?.[j] ?? "";
            return result !== "" && Number.isFinite(Number(result))
              ? Number(result)
              : result;
          }
          return typeof cell === "boolean" ? String(cell) : cell;
        }),
      ),
    };
  } else if (event.status === "choices") {
    return excerpt(event.body, q);
  } else if (event.status === "ui") {
    const ui = JSON.parse(event.body) as UIResponse;
    const block =
      q.block ?? view?.block ?? ui.blocks.findIndex((b) => b.type === "data");
    const b = ui.blocks[block];
    if (b?.type !== "data" || (!q.operation && q.block === undefined && !view))
      return excerpt(responseText(ui), q);
    if (view?.block !== block) view = undefined;
    data = b.data;
  } else data = JSON.parse(event.body) as ChartData;
  if (!data) return { error: "No table" };
  const scope =
    q.scope ??
    (view?.selected !== undefined ? "selected" : view ? "filtered" : "all");
  const single = scope === "page" || scope === "selected";
  if (scope === "selected" && view?.selected === undefined)
    return { error: "No selected record" };
  let rows = data.rows;
  if (data.remote && (data.remote.more || view?.remote || view?.page)) {
    if (!user) return { error: "Sign in required" };
    const filters = scope === "all" ? undefined : view?.remote;
    let token = single ? view?.token : undefined;
    let more = data.remote.more;
    if (filters || token || (single && view?.page)) {
      rows = [];
      more = true;
    }
    const seen = new Set<string>();
    let pages = rows.length ? 1 : 0;
    while (more && (!single || !pages)) {
      if (++pages > 500)
        return { error: "Page limit exceeded. Narrow the filters." };
      const page = await fetchPage(
        q.id,
        owner,
        user,
        { token, filters },
        signal,
      );
      if (page instanceof Response || (page.marker && seen.has(page.marker)))
        return {
          error: "Incomplete source. Cannot calculate a reliable total.",
        };
      if (page.marker) seen.add(page.marker);
      if (rows.length + page.rows.length > 50000)
        return { error: "Row limit exceeded. Narrow the filters." };
      rows = rows.concat(page.rows);
      token = page.next;
      more = token !== undefined;
    }
  }
  if (view && scope !== "all") {
    rows = sortRows(
      filterData({ ...data, rows }, view.query, view.filters),
      view.sort,
    );
    if (single && !data.remote)
      rows = rows.slice(view.page * 50, view.page * 50 + 50);
  }
  if (scope === "selected")
    rows =
      view?.selected !== undefined
        ? rows.slice(view.selected, view.selected + 1)
        : [];
  if (q.search) rows = filterData({ ...data, rows }, q.search, {}).rows;
  return { title: data.title, scope, ...aggregate(rows, data.columns, q) };
}
function excerpt(body: string, q: Query, version?: number) {
  const start = q.search
    ? body.toLowerCase().indexOf(q.search.toLowerCase())
    : (q.offset ?? 0);
  if (start < 0) return { error: "No match" };
  return {
    version,
    offset: start,
    text: body.slice(start, start + 6000),
    more: body.length > start + 6000,
  };
}
