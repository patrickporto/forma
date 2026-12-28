import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
let injected = false;
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: async (req) => {
    const body = await req.json();
    if (body.stream) {
      injected = JSON.stringify(body.messages[0]).includes("Use green dots");
      return new Response(
        'data: {"choices":[{"index":0,"delta":{"content":"Done"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } },
      );
    }
    return Response.json({
      id: "a",
      model: "test",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "Texto reescrito." },
          finish_reason: "stop",
        },
      ],
    });
  },
});
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      SITE_DOMAINS: "demo.forma.test",
      VISION: "true",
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
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + "?settings=skills");
  const zip = Bun.spawnSync([
    "python3",
    "-c",
    `import sys,zipfile
with zipfile.ZipFile(sys.stdout.buffer,'w') as z:
 z.writestr("demo/SKILL.md","---\\nname: demo\\ndescription: Test this demo\\n---\\nUse green dots")`,
  ]).stdout;
  await p.locator(".skillPanel input[type=file]").setInputFiles({
    name: "demo.zip",
    mimeType: "application/zip",
    buffer: zip,
  });
  await p.getByRole("button", { name: /Install · 1/ }).click();
  await p.getByText("/skill demo", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("/skill demo", { exact: true }).waitFor();
  await p.locator(".skillPanel select").selectOption("auto");
  await p.getByText("Library updated").waitFor();
  await p.goto(base);
  await p.locator(".composeField textarea").fill("/skill");
  await p.locator(".skillMenu strong").click();
  assert.equal(
    await p.locator(".composeField textarea").inputValue(),
    "/skill demo ",
  );
  await p.goto(base + "?settings=skills");
  const response = await p.request.post(base + "chat", {
    data: { chat, text: "/skill demo test", model: "test" },
  });
  await response.text();
  assert(injected);
  await p.locator(".skillPanel button[aria-label='Delete demo']").click();
  await p.getByRole("button", { name: "Delete", exact: true }).click();
  await p.getByText("My skills · 0").waitFor();
  console.log(
    "Skills mobile import, persistence, activation, prompt injection and removal OK",
  );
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
