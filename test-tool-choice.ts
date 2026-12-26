import assert from "node:assert/strict";
const host = "http://127.0.0.1:3197/";
let cookie = "";
async function call(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
) {
  const r = await fetch(host + path, {
    method,
    headers: {
      ...(path === "workspace" ? { "X-Temporary-Chat": chat } : {}),
      cookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  assert(r.ok, path + " " + r.status);
  return r;
}
cookie = (await call("session", { fingerprint: crypto.randomUUID() })).headers
  .get("set-cookie")!
  .split(";")[0]!;
const [model] = (await (await call("models")).json()) as string[];
assert(model);
const chat = crypto.randomUUID();
await call("chats", { id: chat, temporary: true });
try {
  for (const [text, create] of [
    ["Nosso RPG é Dark Fantasy", false],
    [
      "Crie um site para esse RPG, apenas um título em HTML sem CSS ou JS.",
      true,
    ],
  ] as const) {
    await (await call("chat", { chat, text, model })).text();
    const event = ((await (await call("workspace")).json()) as any).events
      .filter((e: any) => e.chat === chat)
      .at(-1);
    console.log(text, event.status, event.doc, event.body.slice(0, 90));
    assert.equal(event.role, "assistant");
    assert.equal(event.status, "done");
    assert(!event.body.includes("Falha na conversa"));
    assert.equal(Boolean(event.doc), create);
    if (create) {
      const [doc] = (await (await call("docs/" + event.doc)).json()) as any;
      assert.equal(doc.blocks[0].props.language, "html");
    }
  }
} finally {
  await call("chats/" + chat, undefined, "DELETE");
}
