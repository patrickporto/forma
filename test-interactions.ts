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
  fetch: async (req) => {
    const body = await req.json();
    if (body.stream) {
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
  const field = p.locator(".composeField textarea");
  const button = (name: string) =>
    p.getByRole("button", { name, exact: true }).last();
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "chat/" + chat);
  await field.waitFor();
  await p.waitForTimeout(500);
  const sent: string[] = [];
  await p.route("**/files", async (route) => {
    const name = route
      .request()
      .postDataBuffer()!
      .toString()
      .includes("first.txt")
      ? "first"
      : "second";
    sent.push(name);
    if (sent.length === 2)
      return route.fulfill({ status: 422, body: "Failed upload" });
    await route.continue();
  });
  await p
    .locator('input[type=file][accept*="pdf"]')
    .first()
    .setInputFiles(
      ["first.txt", "second.txt"].map((name) => ({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from("Document content"),
      })),
    );
  await p.locator(".uploadRow").nth(1).waitFor();
  await field.fill("Explain these");
  await button("Send").click();
  await button("Retry second.txt").click();
  await p
    .locator(".assistant .markdown")
    .getByText("Done", { exact: true })
    .waitFor();
  assert.deepEqual(sent, ["first", "second", "second"]);
  await p.locator(".user").last().click({ button: "right" });
  await p.getByRole("menuitem", { name: "Use as draft" }).click();
  assert.equal(await field.inputValue(), "Explain these");
  await p.locator(".chatline button").first().press("Shift+F10");
  await p.getByRole("menuitem", { name: "Delete chat" }).waitFor();
  await p.keyboard.press("Escape");
  await p.locator(".actionPopup").waitFor({ state: "detached" });
  await p.locator(".chatline").first().click({ button: "right" });
  await p.getByRole("menuitem", { name: "Copy link" }).waitFor();
  await p.keyboard.press("Escape");
  await p.locator(".projectsNav button").first().click();
  await p.locator(".projectIndex").waitFor();
  await p.locator(".projectIndex button").first().click();
  await p.locator("dialog input").first().fill("Design system");
  await p.locator("dialog button.dark").click();
  await p.locator(".projectHome").waitFor();
  await p.locator(".projectLinks button").first().click({ button: "right" });
  await p.getByRole("menuitem", { name: "Edit project" }).waitFor();
  await p.keyboard.press("Escape");
  await button("All chats").click();
  await p
    .locator("aside")
    .getByRole("button", { name: "Artifacts", exact: true })
    .click();
  await p.locator(".driveTile").first().click({ button: "right" });
  await p.getByRole("menuitem", { name: "Rename" }).click();
  await p.locator("dialog[open] input").first().waitFor();
  assert.deepEqual(errors, []);
  console.log("Document retry, message and chat menus OK");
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
