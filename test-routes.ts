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
    await page.locator('[aria-label="Configurações"]').first().waitFor();
  }
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await p.goto(base);
  assert.equal((await p.request.get(base + "workspace")).status(), 401);
  await submit(p, "admin@example.org");
  const post = async (path: string, data: object) => {
    const res = await p.request.post(base + path, { data });
    if (!res.ok())
      throw Error(
        path + " " + res.status() + " " + (await res.text()).slice(0, 100),
      );
    return res.json();
  };
  const chat = Bun.randomUUIDv7();
  await post("chats", { id: chat, temporary: false });
  const save = (n: number, doc?: string) =>
    post("docs", {
      chat,
      title: "Meu site",
      doc,
      base: n - 1,
      blocks: [
        {
          type: "codeBlock",
          props: { language: "html" },
          content: [
            {
              type: "text",
              text:
                '<button onclick="this.textContent=123">Teste ' +
                n +
                '</button><script>try{localStorage.getItem("test");document.body.append("unsafe")}catch{}</script>',
              styles: {},
            },
          ],
        },
      ],
    });
  const { doc } = await save(1);
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  p.setDefaultTimeout(5200);
  const folder = await post("drive", {
    action: "folder",
    parent: null,
    name: "Trabalhos",
  });
  await post("drive", { action: "move", ids: [doc], parent: folder.id });
  await post("drive", { action: "star", ids: [doc], starred: true });
  await post("drive", {
    action: "tags",
    ids: [doc],
    add: ["Revisão & QA"],
    remove: [],
  });
  const library = base + "workspace/artifacts/" + folder.id;
  await p.goto(
    library +
      "?type=html&tag=Revis%C3%A3o+%26+QA&favorites=1&view=list&sort=name",
  );
  await p.locator(".driveTrail").getByText("Trabalhos").waitFor();
  assert.equal(await btn("Lista").getAttribute("aria-pressed"), "true");
  const q = p.getByLabel("Buscar artefatos");
  const start = await p.evaluate(() => history.length);
  await q.pressSequentially("Meu site");
  await p.waitForURL(/q=Meu\+site/);
  assert.equal(await p.evaluate(() => history.length), start);
  const filtered = p.url();
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await btn("Copiar link desta visualização").click();
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    filtered,
  );
  await p.reload();
  await btn("Meu site").click();
  const art = base + "artifact/" + doc + "?v=1";
  await p.waitForURL(art);
  await btn("Simular celular").click();
  await btn("Dividido").click();
  await btn("Expandir painel").click();
  const expanded = art + "&mode=split&device=mobile&expanded=1";
  await p.waitForURL(expanded);
  await p.reload();
  await btn("Reduzir painel").waitFor();
  await btn("Compartilhar artefato").click();
  assert.equal(
    await p.locator(".shareDialog input").first().inputValue(),
    expanded,
  );
  await btn("Fechar compartilhamento").click();
  await p.locator(".shareDialog").waitFor({ state: "hidden" });
  assert.equal(await btn("Dividido").getAttribute("aria-pressed"), "true");
  await p.locator(".pageTitle textarea").fill("Alteração local");
  await p.goBack();
  await btn("Cancelar").click();
  await p.waitForURL(expanded);
  assert.equal(
    await p.locator(".pageTitle textarea").inputValue(),
    "Alteração local",
  );
  await p.goBack();
  await btn("Descartar").click();
  await p.waitForURL(filtered);
  await q.waitFor();
  assert.equal(await q.inputValue(), "Meu site");
  await p.goForward();
  await p.waitForURL(expanded);
  await p
    .locator(".artifactHead")
    .getByLabel("Fechar", { exact: true })
    .click();
  await p.waitForURL(filtered);
  await q.waitFor();
  await btn("Configurações").click();
  await btn("Instância").click();
  await p.waitForURL(filtered + "&settings=instance");
  await p.reload();
  await p.getByText("Modelo de linguagem", { exact: true }).waitFor();
  await btn("Fechar configurações").click();
  await p.waitForURL(filtered);
  await p.locator(".settings").waitFor({ state: "hidden" });
  await p.goForward();
  await p.getByText("Modelo de linguagem", { exact: true }).waitFor();
  await p.goBack();
  await p.locator(".settings").waitFor({ state: "hidden" });
  await q.waitFor();
  await p.goto(base + "chat/" + chat);
  const draft = p.getByLabel("Mensagem", { exact: true });
  await draft.fill("Rascunho privado");
  await btn("Configurações").click();
  await btn("Geral").click();
  await p.waitForURL(base + "chat/" + chat + "?settings=general");
  await p.goBack();
  await p.locator(".settings").waitFor({ state: "hidden" });
  assert.equal(await draft.inputValue(), "Rascunho privado");
  await p.goto(base + "chat/" + chat + "?panel=artifacts&expanded=1");
  await btn("Reduzir painel").waitFor();
  await post("projects", { name: "Ação no workspace" });
  await p.goto(base + "workspace/projects?q=A%C3%A7%C3%A3o");
  await p.getByLabel("Buscar projetos").waitFor();
  assert.equal(await p.getByLabel("Buscar projetos").inputValue(), "Ação");
  await p.getByRole("heading", { name: "Projetos", exact: true }).waitFor();
  await p.goto(
    base + "workspace/artifacts/" + Bun.randomUUIDv7() + "?view=list",
  );
  await p.waitForURL(base + "workspace/artifacts?view=list");
  console.log("URLs, filtros, histórico, cancelamento e editor OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
