import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: () =>
    Response.json({
      id: "a",
      model: "test",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "Texto reescrito." },
          finish_reason: "stop",
        },
      ],
    }),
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
    if (await page.locator("[name=name]").count()) await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.locator('[aria-label="Settings"]').first().waitFor();
  }
  await p.goto(base);
  await submit(p, "admin@example.org");
  const chat = Bun.randomUUIDv7();
  assert(
    (
      await p.request.post(base + "chats", {
        data: { id: chat, temporary: false },
      })
    ).ok(),
  );
  let doc: string | undefined;
  for (const n of [0, 1]) {
    const res = await p.request.post(base + "docs", {
      data: {
        chat,
        base: n,
        doc,
        title: "Documento",
        blocks: [
          { id: "first", type: "paragraph", content: "Primeira edição " + n },
          { id: "second", type: "paragraph", content: "Segunda edição " + n },
        ],
      },
    });
    assert(res.ok(), await res.text());
    doc = (await res.json()).doc;
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + "artifact/" + doc);
  const tools = p.locator(".docTools");
  const click = (name: string) =>
    tools.getByRole("button", { name, exact: true }).first().click();
  await click("Compare");
  assert.equal(await tools.locator(".docChange").count(), 2);
  await click("Accept");
  await click("Reject");
  const editor = p.locator(".paper .bn-editor");
  assert.match(await editor.innerText(), /Primeira edição 0/);
  assert.match(await editor.innerText(), /Segunda edição 1/);
  await editor.getByText("Segunda edição 1").dblclick();
  await p.locator(".inlineDocumentAction").first().click();
  await tools.locator("textarea").fill("Reescreva");
  await click("Rewrite · 1");
  await click("Accept");
  assert.match(await editor.innerText(), /Texto reescrito/);
  await click("Notes");
  await tools.locator("textarea").fill("Verificar amanhã");
  await click("Comment");
  await click("Resolve");
  await click("Reopen");
  for (const format of ["PDF", "Word (.docx)", "Markdown"]) {
    await click("Export");
    const [dl] = await Promise.all([p.waitForEvent("download"), click(format)]);
    const file = Bun.file(await dl.path());
    assert(file.size > 12);
    if (format === "Markdown")
      assert.match(await file.text(), /Texto reescrito/);
    if (format === "PDF") assert.equal(await file.slice(0, 4).text(), "%PDF");
    if (format.startsWith("Word"))
      assert.equal(await file.slice(0, 2).text(), "PK");
  }
  await p.getByRole("button", { name: "Save version" }).click();
  await p.waitForFunction(() => document.body.innerText.includes("v3"));
  await p.reload();
  await click("Notes 1");
  await tools.getByText("Verificar amanhã").waitFor();
  await click("Delete");
  await tools.locator(".docNote").waitFor({ state: "detached" });
  console.log("Mobile rewrite, comparison, notes, save and exports OK");
} catch (e) {
  console.log(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      -440,
    ),
  );
  throw e;
} finally {
  server.kill();
  mock.stop(true);
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
