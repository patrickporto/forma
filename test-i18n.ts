import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: { ...process.env, PORT: "0", MODELS: "test" },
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
  const p = await browser.newPage(),
    g = await browser.newPage();
  for (const page of [p, g]) page.setDefaultTimeout(4000);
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

  const btn = (name: string) =>
    p.getByRole("button", { name, exact: true }).first();
  await p.goto(base);
  await btn("Create administrator").waitFor();
  await submit(p, "admin@example.org");
  await btn("Settings").click();
  await btn("General").click();
  const path = p.url();
  await btn("Language").click();
  await btn("Português (Brasil)").click();
  await btn("Reload").click();
  await btn("Idioma").waitFor();
  assert.equal(p.url(), path);
  assert.equal(await p.locator("html").getAttribute("lang"), "pt-BR");
  await g
    .context()
    .addCookies(
      (await p.context().cookies()).filter((c) => c.name !== "forma_language"),
    );
  const errors = await Promise.all(
    [p, g].map(
      async (page) =>
        (
          await (
            await page.request.post(base + "sites/review", {
              data: { html: "" },
            })
          ).json()
        ).errors[0],
    ),
  );
  assert.deepEqual(errors, [
    "Página sem conteúdo visível.",
    "Page has no visible content.",
  ]);
  await btn("Idioma").click();
  await btn("English").click();
  await btn("Recarregar").click();
  await btn("Language").waitFor();
  assert.equal(p.url(), path);
  await btn("Close settings").click();
  await p.screenshot({ path: "/tmp/en-home.png" });
  console.log("Language switching, routing and request isolation OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
