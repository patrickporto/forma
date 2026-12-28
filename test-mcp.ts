import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const token = crypto.randomUUID();
let calls: string[] = [];
let prompts = "";
const endpoint = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    if (req.headers.get("authorization") !== "Bearer " + token)
      return new Response(null, { status: 401 });
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const { id, method, params } = (await req.json()) as any;
    if (!id && id !== 0) return new Response(null, { status: 202 });
    const respond = (result: unknown) =>
      Response.json({ jsonrpc: "2.0", id, result });
    if (method === "initialize")
      return respond({
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "Demo", version: "1" },
      });
    if (method === "tools/list")
      return respond({
        tools: ["lookup", "change", "blocked"].map((name) => ({
          name,
          description: name === "lookup" ? "Lookup by tag" : "Update by tag",
          inputSchema: {
            type: "object",
            properties: { tag: { type: "string" } },
          },
          annotations: { readOnlyHint: name === "lookup" },
        })),
      });
    if (method === "tools/call") {
      calls.push(params.name + ":" + params.arguments.tag);
      return respond({ content: [{ type: "text", text: "record-4856" }] });
    }
    return new Response(null, { status: 400 });
  },
});
let failSummary = false;
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    const b = (await req.json()) as any;
    if (!b.stream) {
      const message = b.tools?.length
        ? {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "q",
                type: "function",
                function: {
                  name: "selected_tool",
                  arguments: JSON.stringify({ tag: "books" }),
                },
              },
            ],
          }
        : { role: "assistant", content: "Library" };
      return Response.json({
        id: "t",
        model: "test",
        choices: [
          {
            index: 0,
            message,
            finish_reason: b.tools?.length ? "tool_calls" : "stop",
          },
        ],
      });
    }
    if (failSummary)
      return Response.json({ error: { message: "test" } }, { status: 400 });
    prompts = JSON.stringify(b.messages);
    const payload = {
      id: "a",
      model: "test",
      choices: [
        {
          index: 0,
          delta: { role: "assistant", content: "Found record" },
          finish_reason: "stop",
        },
      ],
    };
    return new Response(
      "data: " + JSON.stringify(payload) + "\n\ndata: [DONE]\n\n",
      { headers: { "Content-Type": "text/event-stream" } },
    );
  },
});
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      MODELS: "test",
      LLM_URL: mock.url.href,
      LLM_KEY: "",
      EMBEDDING_MODEL: "",
    },
    stdout: "pipe",
  });
let server = start();
const address = async () =>
  new TextDecoder()
    .decode((await server.stdout.getReader().read()).value)
    .trim();
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  let base = await address();
  const p = await browser.newPage();
  p.setDefaultTimeout(6000);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    await page.locator("[name=email]").waitFor();
    if (await page.locator("[name=name]").count())
      await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.locator('[aria-label="Settings"]').first().waitFor();
  }
  await p.goto(base);
  await submit(p, "admin@example.org");
  const config = {
    name: "library",
    url: endpoint.url.href + "mcp",
    key: token,
    tools: ["lookup", "change"],
  };
  const discover = await p.request.post(base + "mcp/discover", {
    data: config,
  });
  assert.equal(discover.status(), 200, await discover.text());
  assert.equal((await discover.json()).length, 3);
  const button = (name: string) =>
    p.getByRole("button", { name, exact: true }).first();
  await button("Settings").click();

  await button("Global MCP Servers").click();
  await button("Add server").click();
  await p.getByLabel("Server name", { exact: true }).fill(config.name);
  await p.getByLabel("Streamable HTTP", { exact: true }).fill(config.url);
  await p.locator(".mcpConnection input[type=password]").fill(token);
  await p.locator(".mcpConnection[data-state=online]").waitFor();

  await p.locator(".mcpTabs button").last().click();
  await p.setViewportSize({ width: 375, height: 760 });
  await p.getByRole("searchbox", { name: "Search tools" }).fill("lookup");
  assert.equal(await p.locator(".mcpTool").count(), 1);
  await button("Details · lookup").click();
  await p.locator(".mcpDescription").waitFor();
  await p.getByRole("searchbox", { name: "Search tools" }).fill("");
  await p.locator(".mcpTool").last().waitFor();
  assert(
    await p
      .locator(".mcpHub")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );

  await p.setViewportSize({ width: 1280, height: 800 });
  await p
    .getByRole("switch", { name: "Automatically include new tools" })
    .click();
  assert.equal(await p.locator(".mcpTool [aria-pressed=true]").count(), 3);
  await p.getByRole("button", { name: "Deselect visible" }).click();
  for (const tool of config.tools)
    await p.locator(".mcpTools").getByText(tool, { exact: true }).click();
  const saving = p.waitForResponse(
    (r) => r.url() === base + "instance" && r.request().method() === "POST",
  );
  await p.locator(".instanceActions .dark").click();
  const saved = await saving;
  await button("Close settings").click();
  assert.equal(saved.status(), 200, await saved.text());
  assert(!(await saved.text()).includes(token));
  assert(
    !(await Bun.file(dir + "/data/forma.sqlite-wal").text()).includes(token),
  );
  const guest = await browser.newPage();
  await guest.goto(base);
  await guest.locator("textarea[aria-label=Message]").waitFor();
  assert.equal((await guest.request.get(base + "mcp/tools")).status(), 403);
  assert.equal(
    (
      await guest.request.post(base + "mcp/discover", { data: config })
    ).status(),
    403,
  );
  const field = p.locator("textarea[aria-label=Message]");
  await field.fill("/mcp");
  await p.getByRole("button", { name: "library/lookup" }).click();
  assert.equal(await field.inputValue(), "/mcp library/lookup ");
  await field.fill("/mcp library/lookup find books");
  await p.getByRole("button", { name: "Send", exact: true }).click();
  await p.getByText("Found record", { exact: true }).waitFor();
  assert.deepEqual(calls, ["lookup:books"]);
  assert(prompts.includes("record-4856"));
  assert(!prompts.includes(token));
  const workspace = async () =>
    (await p.request.get(base + "workspace")).json();
  const chat = (await workspace()).chats[0].id;
  const send = async (text: string) => {
    const r = await p.request.post(base + "chat", {
      data: { chat, text, model: "test", messageId: Bun.randomUUIDv7() },
    });
    assert(r.ok(), await r.text());
    return (await workspace()).events.at(-1);
  };
  assert.equal(
    (await send("/mcp library/blocked {}")).status,
    "response_failed",
  );
  assert.equal(
    (await send("/mcp library/change guess")).status,
    "response_failed",
  );
  assert.deepEqual(calls, ["lookup:books"]);
  assert.equal(
    (await send('/mcp library/change {"tag":"new"}')).status,
    "done",
  );
  assert.deepEqual(calls, ["lookup:books", "change:new"]);
  failSummary = true;
  const request = {
    chat,
    model: "test",
    messageId: Bun.randomUUIDv7(),
    text: '/mcp library/change {"tag":"once"}',
  };
  await p.request.post(base + "chat", { data: request });
  const failed = (await workspace()).events.at(-1);
  assert.equal(failed.status, "response_failed");
  failSummary = false;
  await p.request.post(base + "chat", {
    data: { ...request, retryFailure: failed.id },
  });
  assert.deepEqual(calls, ["lookup:books", "change:new", "change:once"]);
  assert.equal((await workspace()).events.at(-1).status, "response_failed");
  server.kill();
  await server.exited;
  server = start();
  base = await address();
  const patch = await p.request.post(base + "instance", {
    data: { mcp: [{ ...config, key: undefined }] },
  });
  assert(patch.ok());
  assert(
    (
      await p.request.post(base + "mcp/discover", {
        data: { ...config, key: undefined },
      })
    ).ok(),
  );
  assert.equal(
    (
      await p.request.post(base + "mcp/discover", {
        data: {
          ...config,
          url: endpoint.url.href + "different",
          key: undefined,
        },
      })
    ).status(),
    502,
  );
  console.log(
    "MCP discovery, encrypted credentials, access, allowlist, chat and explicit arguments OK",
  );
} catch (e) {
  console.error(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      -420,
    ),
  );
  throw e;
} finally {
  endpoint.stop(true);
  mock.stop(true);
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
