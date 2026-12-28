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
const browser = await chromium.launchPersistentContext(dir + "/browser", {
  executablePath: "/usr/bin/chromium",
});
try {
  let base = await address();
  const p = await browser.newPage();
  await p.bringToFront();
  p.setDefaultTimeout(4500);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    await page.locator("[name=email]").waitFor();
    if (await page.locator("[name=name]").count()) await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.locator('[aria-label="Configurações"]').first().waitFor();
  }
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  const loading = await browser.newPage();
  loading.setDefaultTimeout(4500);
  await loading.setViewportSize({width: 375,height: 667});
  await loading.emulateMedia({reducedMotion:"reduce"});
  let release!:()=>void;
  const delay = new Promise<void>(resolve=>{release=resolve});
  await loading.route("**/session",async route=>{await delay;await route.abort()});
  await loading.goto(base,{waitUntil:"commit"});
  await loading.getByText("Abrindo seu espaço…").waitFor();
  assert(await loading.locator(".boot button").isHidden());
  assert.equal(await loading.locator(".boot path").first().evaluate(el=>getComputedStyle(el).animationName),"none");
  await loading.screenshot({path:"/tmp/forma-boot.png"});
  release();
  await loading.getByRole("button",{name:"Tentar novamente"}).waitFor();
  await loading.close();
  await p.goto(base);
  await p.locator(".boot").waitFor({state:"detached"});
  assert.equal((await p.request.get(base + "workspace")).status(), 401);
  await submit(p, "admin@example.org");
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => console.log(e.message.slice(0, 130)));
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  const manifest = await (
    await p.request.get(base + "manifest.webmanifest")
  ).json();
  assert.equal(manifest.display, "standalone");
  for (const i of [
    ...manifest.icons,
    ...manifest.shortcuts.flatMap((s: any) => s.icons),
  ]) {
    const png = await p.request.get(new URL(i.src, base).href);
    assert.equal(png.status(), 200);
    assert.equal((await png.body()).readUInt32BE(16), parseInt(i.sizes));
  }
  const cdp = await p.context().newCDPSession(p);
  const errors = await cdp.send("Page.getInstallabilityErrors");
  console.log(
    "Instalação",
    errors.installabilityErrors.map((e) => e.errorId),
  );
  assert.equal(errors.installabilityErrors.length, 0);
  await p.waitForTimeout(430);
  await p.screenshot({ path: "/tmp/forma-desktop.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(480);
  await p.screenshot({ path: "/tmp/forma-mobile.png" });
  await p.getByRole("button", { name: "Escrever", exact: true }).click();
  await p.locator(".examples button").first().click();
  const draft = p.getByLabel("Mensagem", { exact: true });
  assert((await draft.inputValue()).includes("roteiro"));
  await p.context().setOffline(true);
  await p.locator(".offlineNote").waitFor();
  assert(await p.locator(".send").isDisabled());
  await p.context().setOffline(false);
  await p.locator(".offlineNote").waitFor({ state: "hidden" });
  assert((await draft.inputValue()).includes("roteiro"));
  await p.setViewportSize({ width: 1250, height: 830 });
  const project = await (
    await p.request.post(base + "projects", { data: { name: "Café tropical" } })
  ).json();
  await p.reload();
  await p.locator(".findOpen").waitFor();
  await p.keyboard.press("Control+k");
  await p.getByRole("combobox").fill("cafe");
  await p.getByRole("option", { name: /Café tropical/ }).waitFor();
  await p.keyboard.press("Enter");
  await p.waitForURL(base + "workspace/project/" + project.id);
  const keys = await p.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (name) =>
          (await (await caches.open(name)).keys()).map(
            (r) => new URL(r.url).pathname,
          ),
        ),
      )
    ).flat(),
  );
  assert(
    keys.includes("/offline.html") &&
      keys.every((path) =>
        /^\/(icons\/|manifest.webmanifest|offline.html)/.test(path),
      ),
  );
  await p.context().setOffline(true);
  await p.reload();
  await p.getByText("Sem conexão", { exact: true }).waitFor();
  await p.context().setOffline(false);
  await p.getByRole("heading", { name: "Café tropical" }).waitFor();
  console.log("PWA, busca e reconexão OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
