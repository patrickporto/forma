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
  const settings = p.locator("dialog.settings[open]");
  const animation = () =>
    settings.evaluate((el) => getComputedStyle(el).animationName);
  await btn("Settings").click();
  assert.equal(await animation(), "dialogEnter");
  await btn("General").click();
  await settings
    .locator(".settingsTabs [aria-pressed=true] .selectionMark")
    .waitFor();
  await btn("Language").click();
  await btn("Português (Brasil)").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForFunction(
    () => document.querySelectorAll("dialog[open]").length === 1,
  );
  assert(await btn("Language").evaluate((el) => document.activeElement === el));
  await btn("Instance").click();
  const summary = p.locator("summary").filter({ hasText: "Language model" });
  await summary.click();
  await p.waitForSelector("details[open]:has-text('Language model')");
  await summary.press("Enter");
  await p.waitForSelector("details:not([open]):has-text('Language model')", {
    state: "attached",
  });
  await settings.evaluate((el) =>
    el.addEventListener("animationstart", (e) => {
      if ((e as AnimationEvent).animationName === "dialogExit")
        document.body.dataset.exited = "yes";
    }),
  );
  await p.keyboard.press("Escape");
  await settings.waitFor({ state: "hidden" });
  assert.equal(await p.locator("body").getAttribute("data-exited"), "yes");
  const entering = (selector: string) =>
    p
      .locator(selector)
      .evaluate((el) =>
        el.getAnimations().some((a) => a.id === "screen-enter"),
      );
  await btn("Projects").click();
  assert(await entering(".projectIndex"));
  await btn("Artifacts").click();
  assert(await entering(".drive"));
  await btn("New chat").click();
  assert(await entering(".welcome"));
  await p
    .locator(".welcome")
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await p.locator(".composer textarea").fill("Draft");
  assert.equal(await entering(".welcome"), false);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await btn("Settings").click();
  assert.equal(await animation(), "none");
  await p.keyboard.press("Escape");
  await settings.waitFor({ state: "hidden" });
  await btn("Projects").click();
  assert.equal(await entering(".projectIndex"), false);
  console.log("Dialog motion, focus, disclosures and reduced motion OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
