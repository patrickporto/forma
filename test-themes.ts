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

  await p.waitForTimeout(450);
  await p.screenshot({ path: "/tmp/cotton-home.png" });
  assert.equal(
    await p.locator("html").getAttribute("data-theme"),
    "cotton-candy",
  );
  await btn("Settings").click();
  await btn("General").click();
  await p.waitForTimeout(380);
  await p.screenshot({ path: "/tmp/themes-panel.png" });
  for (const theme of [
    "Deep Ocean",
    "Steel Sky",
    "Grape Soda",
    "Midnight Bloom",
    "Lilac Haze",
    "Neon Citrus",
    "Cotton Candy",
    "Aurora Night",
  ]) {
    const saved = p.waitForResponse(
      (r) => r.url() === base + "preferences/theme",
    );
    await btn(theme).click();
    assert.equal((await saved).status(), 200);
    assert.equal(
      await p.locator("html").getAttribute("data-theme"),
      theme.toLowerCase().replaceAll(" ", "-"),
    );
  }
  await p.reload();
  await btn("Aurora Night").waitFor();
  assert.equal(await btn("Aurora Night").getAttribute("aria-pressed"), "true");
  await btn("Close settings").click();
  await p.waitForTimeout(350);
  await p.screenshot({ path: "/tmp/aurora-home.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/tmp/night-mini.png" });
  await p.goto(base + "?settings=general");
  await btn("Midnight Bloom").waitFor();
  await p.waitForTimeout(300);
  await p.screenshot({ path: "/tmp/theme-mobile.png" });
  await btn("Midnight Bloom").click();
  await btn("Close settings").click();
  await p.waitForTimeout(350);
  await p.screenshot({ path: "/tmp/midnight-mini.png" });
  assert.equal(
    (
      await p.request.post(base + "preferences/theme", {
        data: { theme: "made-up" },
      })
    ).status(),
    422,
  );
  await g.goto(base);
  await g.locator("html[data-theme=cotton-candy]").waitFor();
  console.log("Theme selection, user isolation and persistence OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
