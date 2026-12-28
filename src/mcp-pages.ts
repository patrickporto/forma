import { db, one } from "./store";
import { encrypt, decrypt } from "./instance";
import { runMcp, mcpCommand } from "./mcp";
import {
  parsePage,
  controls,
  type Source,
  type SourcePage,
} from "./table-pages";
import type { ChartData } from "./chart-data";

db.exec(`CREATE TABLE IF NOT EXISTS response_sources(event TEXT PRIMARY KEY, recipe TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS remove_response_source AFTER DELETE ON events BEGIN DELETE FROM response_sources WHERE event=OLD.id; END;`);
type Recipe = {
  source: Source;
  pagination: SourcePage["pagination"];
  fields: string[];
  next?: number | string;
};
export function saveSource(
  event: string,
  source: Source,
  { pagination, fields, next }: SourcePage,
) {
  db.run("insert into response_sources values(?,?)", [
    event,
    encrypt(JSON.stringify({ source, pagination, fields, next })),
  ]);
}
export async function fetchPage(
  id: string,
  owner: string,
  user: { id: string; admin: number },
  body: { token?: string; filters?: Record<string, string> },
  signal: AbortSignal,
) {
  const saved = one(
    "select r.recipe,e.body from response_sources r join events e on e.id=r.event join chats c on e.chat=c.id where e.id=? and e.status='data' and c.owner=? and (c.expires is null or c.expires>?)",
    id,
    owner,
    Date.now(),
  );
  if (!saved) return new Response(null, { status: 404 });
  const { source, pagination, fields, next } = JSON.parse(
    decrypt(saved.recipe),
  ) as Recipe;
  const table = JSON.parse(saved.body) as ChartData;
  const allowed = controls(source);
  const args = { ...source.args };
  const bad = () => new Response(null, { status: 400 });
  let position = next;
  if (body.token) {
    try {
      const token = JSON.parse(decrypt(body.token));
      if (
        token.type !== "table-page" ||
        token.id !== id ||
        token.query !== JSON.stringify(body.filters ?? {})
      )
        return bad();
      position = token.next;
    } catch {
      return bad();
    }
  }
  for (const [key, v] of Object.entries(body.filters ?? {})) {
    if (
      !Object.hasOwn(allowed, key) ||
      (allowed[key].length && !allowed[key].includes(v))
    )
      return bad();
    args[key] = v;
  }
  if (!body.token && body.filters !== undefined) {
    delete args[pagination.key];
    if (pagination.kind !== "cursor") args[pagination.key] = pagination.start;
  } else {
    if (position == null) return bad();
    args[pagination.key] = position;
  }
  const match = ("/mcp " + source.path + " " + JSON.stringify(args)).match(
    mcpCommand,
  );
  if (!match) return bad();
  let page: SourcePage | undefined;
  try {
    await runMcp(
      match,
      user,
      undefined,
      signal,
      () => false,
      undefined,
      undefined,
      (raw, live) => {
        if (live) page = parsePage(raw, live, { pagination, fields, table });
      },
      source.url,
    );
  } catch {
    return new Response(null, { status: 502 });
  }
  if (!page) return new Response(null, { status: 422 });
  return {
    rows: page.table.rows,
    total: page.total,
    next:
      page.next === undefined
        ? undefined
        : encrypt(
            JSON.stringify({
              type: "table-page",
              id,
              query: JSON.stringify(body.filters ?? {}),
              next: page.next,
            }),
          ),
    marker:
      page.next === undefined
        ? undefined
        : new Bun.CryptoHasher("sha256")
            .update(JSON.stringify(page.next))
            .digest("hex"),
  };
}
