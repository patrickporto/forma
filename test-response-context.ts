import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const cwd = process.cwd(),
  dir = mkdtempSync(tmpdir() + "/forma-context-");
process.chdir(dir);
const endpoint = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const { id, method, params } = await req.json();
    if (id == null) return new Response(null, { status: 202 });
    const result =
      method === "initialize"
        ? {
            protocolVersion: params.protocolVersion,
            capabilities: { tools: {} },
            serverInfo: { name: "fixture", version: "1" },
          }
        : method === "tools/list"
          ? {
              tools: [
                {
                  name: "list",
                  annotations: { readOnlyHint: true },
                  inputSchema: {
                    type: "object",
                    properties: { offset: { type: "integer" } },
                  },
                },
              ],
            }
          : {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [{ name: "B", amount: 7 }],
                    total: 2,
                  }),
                },
              ],
            };
    return Response.json({ jsonrpc: "2.0", id, result });
  },
});
try {
  const { db, uid } = await import("./src/store");
  const { contextCatalog, lookup } = await import("./src/response-context");
  const { configure } = await import("./src/instance");
  const { saveSource } = await import("./src/mcp-pages");
  const { parsePage } = await import("./src/table-pages");
  const { sheetBlock } = await import("./src/sheet");
  const chat = uid(),
    owner = uid(),
    event = uid(),
    doc = uid(),
    user = { id: owner, admin: 1 };
  db.run("insert into chats(id,owner) values(?,?)", [chat, owner]);
  const url = endpoint.url.href + "mcp";
  configure({ mcp: [{ name: "fixture", url, tools: ["list"] }] });
  const source = {
    path: "fixture/list",
    url,
    args: {},
    properties: { offset: { type: "integer" } },
  };
  const page = parsePage(
    JSON.stringify({ items: [{ name: "A", amount: 5 }], total: 2 }),
    source,
  )!;
  db.run(
    "insert into events(id,chat,role,status,body) values(?,?,'assistant','data',?)",
    [event, chat, JSON.stringify({ ...page.table, remote: { more: true } })],
  );
  saveSource(event, source, page);
  db.run(
    "insert or replace into chat_context(chat,through_event,digest) values(?,?,?)",
    [chat, event, "Compacted"],
  );
  const { view, prompt } = contextCatalog(
    chat,
    JSON.stringify({
      event,
      sort: { index: 1, dir: -1 },
      query: "B",
      filters: {},
      page: 1,
      selected: 0,
    }),
  );
  assert.ok(prompt.includes(event) && view);
  const read = (q: Parameters<typeof lookup>[3], account = owner) =>
    lookup(
      chat,
      account,
      user,
      q,
      view,
      AbortSignal.timeout(5000),
    ) as Promise<any>;
  assert.equal(
    (
      await read({
        id: event,
        operation: "sum",
        column: "amount",
        scope: "all",
      })
    ).value,
    12,
  );
  assert.equal(
    (await read({ id: event, operation: "count", scope: "filtered" })).count,
    1,
  );
  assert.deepEqual((await read({ id: event, scope: "selected" })).rows, [
    ["B", 7],
  ]);
  assert.ok((await read({ id: event }, uid())).error);
  assert.ok(
    "error" in
      (await lookup(
        uid(),
        owner,
        user,
        { id: event },
        view,
        AbortSignal.timeout(1000),
      )),
  );
  for (const version of [1, 2]) {
    const id = uid();
    db.run(
      "insert into events(id,chat,role,status,body) values(?,?,'assistant','done','Budget')",
      [id, chat],
    );
    db.run(
      "insert into revisions(id,doc,chat,title,body,version,event,blocks) values(?,?,?,'Budget','',?,?,?)",
      [
        uid(),
        doc,
        chat,
        version,
        id,
        JSON.stringify([sheetBlock([["Amount"], [version], ["=A2*2"]])]),
      ],
    );
  }
  assert.equal(
    (await read({ id: doc, version: 1, column: "Amount", operation: "sum" }))
      .value,
    3,
  );
  assert.equal(
    (await read({ id: doc, column: "Amount", operation: "sum" })).value,
    6,
  );
  assert.equal(
    (await read({ id: "find", search: "Budget" })).matches.length,
    2,
  );
  db.run("delete from events where id=?", [event]);
  assert.ok((await read({ id: event })).error);
  db.close();
  console.log(
    "Verified pagination, filters, selection, formulas, versions, ownership, isolation and deletion",
  );
} finally {
  endpoint.stop(true);
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
}
