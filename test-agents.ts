import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
if (process.env.TEST_LOCAL_SEARCH)
  symlinkSync(process.cwd() + "/.venv-search", dir + "/.venv-search");
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
let calls = 0,
  searches = 0;
const mock = Bun.serve({
  port: 0,
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/search") {
      searches++;
      return Response.json({
        results: [
          {
            url: "https://example.org/" + searches,
            title: "Study " + searches,
            content: "Sample data.",
          },
        ],
      });
    }
    if (!u.pathname.endsWith("chat/completions"))
      return new Response(null, { status: 404 });
    const outputs = [
      "first query\nsecond query\nthird query",
      "followup",
      "Draft [1]",
      "Verify dates",
      "Report [99]",
      "Report [98]",
      "Corrected report [1]",
    ];
    return Response.json({
      id: "test",
      model: "test",
      created: 123,
      object: "chat.completion",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: outputs[calls++] },
          finish_reason: "stop",
        },
      ],
    });
  },
});
mkdirSync(dir + "/data");
const db = new Database(dir + "/data/forma.sqlite");
db.exec(
  "create table instance_config(id integer primary key,data text not null)",
);
db.run("insert into instance_config values(1,?)", [
  JSON.stringify({
    web: "searxng",
    webUrl: mock.url.origin,
    llmUrl: mock.url.origin + "/v1",
  }),
]);
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      MODELS: "test",
      COMFY_URL: mock.url.origin,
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
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(6000);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    if (await page.locator("[name=name]").count()) await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.getByLabel("Media studio").first().waitFor();
  }
  await p.goto(base);
  await submit(p, "admin@example.org");

  async function post(path: string, data?: object) {
    const res = await p.request.post(new URL(path, base).href, { data });
    assert.equal(res.status(), 200, await res.text());
    return res.json();
  }
  const { id } = await post("/agents", {
    task: "Research this",
    model: "test",
    research: true,
  });
  const get = () =>
    db.query<any, any[]>("select * from agent_runs where id=?").get(id);
  for (let i = 0; i < 100 && get().stage !== "failed"; i++)
    await Bun.sleep(100);
  assert.equal(get().error, "Invalid citation number");
  assert.equal(searches, 5);
  await post("/agents/" + id + "/retry");
  server.kill();
  await server.exited;
  server = start();
  base = await address();
  for (let i = 0; i < 100 && get().stage !== "done"; i++) await Bun.sleep(100);
  assert.equal(get().stage, "done");
  assert.equal(calls, 7);
  assert.equal(searches, 5);
  assert.equal(JSON.parse(get().checkpoint).report, "Corrected report [1]");
  const { id: second } = await post("/agents", {
    task: "Stop",
    model: "test",
    research: false,
  });
  await post("/agents/" + second + "/cancel");
  assert.equal(
    db.query<any, any[]>("select stage from agent_runs where id=?").get(second)
      .stage,
    "cancelled",
  );
  await p.goto(base);
  await p.getByLabel("Menu", { exact: true }).first().click();
  await p.getByLabel("Background agents", { exact: true }).first().click();
  await p.locator(".agentPanel .citationMark").first().click();
  await p.locator(".evidenceDialog").getByText("Study 1").first().waitFor();
  console.log(
    "Agent checkpoint, research, citation repair, cancel, report UI OK",
  );
} finally {
  await browser.close();
  server.kill();
  await server.exited;
  mock.stop(true);
  rmSync(dir, { recursive: true, force: true });
}
