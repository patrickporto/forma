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
    if(await page.locator("[name=name]").count()) await page.fill("[name=name]","Administrator");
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
  await p.goto(base);
  assert.equal((await p.request.get(base + "workspace")).status(), 401);
  await submit(p, "admin@example.org");
  await g
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await g.goto(base);
  await g.locator('[aria-label="Configurações"]').first().waitFor();
  assert.equal((await g.request.get(base + "instance")).status(), 403);
  const data = { action: "register", email: "test@example.org", password };
  assert.equal((await g.request.post(base + "auth", { data })).status(), 403);
  await p.click('[aria-label="Configurações"]');
  await p.getByText("Instância", { exact: true }).click();
  for (const name of ["Permitir visitantes", "Permitir novos cadastros"])
    await p.getByRole("switch", { name }).click();
  await p.getByText("Modelo de linguagem", { exact: true }).click();
  await p.getByLabel("Modelos disponíveis").fill("new-model");
  const key = crypto.randomUUID();
  await p.getByLabel("Chave do LLM").fill(key);
  await Promise.all([
    p.waitForResponse(
      (r) => r.url() === base + "instance" && r.request().method() === "POST",
    ),
    p.getByText("Salvar alterações").click(),
  ]);
  assert.equal((await g.request.get(base + "workspace")).status(), 401);
  await g.reload();
  await g.getByText("Criar conta", { exact: true }).click();
  await g.fill("[name=name]","Test User");
  await g.fill("[name=email]",data.email);
  await g.fill("[name=password]",password);
  await g.fill("[name=confirm]",password);
  await g.click("form .dark");
  await g.locator(".accountForm [role=status]").waitFor();
  const members=await (await p.request.get(base+"instance/users")).json();
  const member=members.find((x:any)=>x.email===data.email);
  assert.equal(member.status,"pending");
  assert.equal((await p.request.post(base+"instance/users",{data:{id:member.id,action:"approve"}})).status(),200);
  await submit(g,data.email);
  assert.equal(
    (
      await g.request.post(base + "instance", { data: { guests: true } })
    ).status(),
    403,
  );
  server.kill();
  await server.exited;
  server = start();
  base = await address();
  const response = await p.request.get(base + "instance");
  assert(!(await response.text()).includes(key));
  const cfg = await response.json();
  assert.equal(cfg.configured.llmKey, true);
  assert.equal(cfg.values.models, "new-model");
  await p.goto(base);
  await p.evaluate(async () => {
    await fetch("/logout", { method: "POST" });
  });
  assert.equal((await p.request.get(base + "instance")).status(), 401);
  await p.goto(base);
  await submit(p, "admin@example.org");
  assert.equal((await p.request.get(base + "instance")).status(), 200);
  console.log("Instance OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
