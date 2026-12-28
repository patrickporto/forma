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
  assert.equal(doc[14], "7");
  await p.goto(base + "chat/" + chat);
  await p.locator(".artifactLink").first().click();
  await p.waitForURL(base + "artifact/" + doc + "?v=1");
  await p.goBack();
  await p.waitForURL(base + "chat/" + chat);
  await p.goForward();
  await p.waitForURL(base + "artifact/" + doc + "?v=1");
  await p.reload();
  const button = p.getByRole("button", {
    name: "Compartilhar artefato",
    exact: true,
  });
  await button.click();
  await p.getByText("Publicar · v1", { exact: true }).click();
  const url = await p
    .locator(".shareDialog .linkRow")
    .nth(1)
    .locator("input")
    .inputValue();
  assert.ok(new URL(url).pathname.startsWith("/public/"));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await button.click();
  await p.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    }),
  );
  for (const index of [0, 1]) {
    const row = p.locator(".linkRow").nth(index);
    const expected = await row.locator("input").inputValue();
    await row.locator("button").click();
    await p
      .locator(".copyStatus")
      .nth(index)
      .filter({ hasText: "Copiado" })
      .waitFor();
    await p.evaluate(() => {
      const input = document.createElement("textarea");
      document.querySelector("dialog[open]")!.append(input);
      input.focus();
    });
    await p.keyboard.press("Control+v");
    assert.equal(
      await p.locator("dialog textarea").last().inputValue(),
      expected,
    );
    await row.locator("a").click();
    if (!index) {
      await p.locator(".shareDialog").waitFor({ state: "detached" });
      await button.click();
    }
  }
  await p.waitForURL(url);
  await p.getByText("Teste 1").waitFor();
  await p.goBack();
  await p.waitForURL(base + "artifact/" + doc + "?v=1");
  await p.setViewportSize({ width: 1280, height: 800 });
  for (const path of [
    "c/" + chat,
    "a/" + doc,
    "p/" + new URL(url).pathname.split("/").at(-1),
  ]) {
    const retired = await p.request.get(base + path, { maxRedirects: 0 });
    assert.equal(retired.status(), 404);
  }
  await post("instance", { guests: false });
  assert.equal((await g.request.get(base + "sharing/" + doc)).status(), 401);
  await g.goto(url);
  await g.getByText("Teste 1").click();
  await g.getByText("123").waitFor();
  assert(!(await g.locator("body").innerText()).includes("unsafe"));
  await save(2, doc);
  await g.reload();
  await g.getByText("Teste 1").waitFor();
  await p.reload();
  await button.click();
  await p.locator(".shareDialog select").selectOption("2");
  await p.getByText("Atualizar publicação · v2", { exact: true }).click();
  await p.getByText("Publicado · Versão 2").waitFor();
  await g.reload();
  await g.getByText("Teste 2").waitFor();
  await p.getByText("Despublicar", { exact: true }).click();
  await p.getByText("Acesso público desativado").waitFor();
  assert.equal((await g.request.get(url)).status(), 404);
  const again = await post("sharing/" + doc, { publish: true, version: 1 });
  assert.notEqual(new URL(url).pathname, again.path);
  const text = await post("docs", {
    chat,
    title: "Documento",
    base: 0,
    blocks: [{ type: "paragraph", content: "Texto público" }],
  });
  const published = await post("sharing/" + text.doc, {
    publish: true,
    version: 1,
  });
  await g.goto(new URL(published.path, base).href);
  await g.getByText("Texto público").waitFor();
  await p.goto(base + "workspace/artifacts");
  await p.getByRole("button", { name: "Publicados", exact: true }).click();
  await p.getByText("Público · v1").first().waitFor();
  const temp = Bun.randomUUIDv7();
  await post("chats", { id: temp, temporary: true });
  const privateDoc = await post("docs", {
    chat: temp,
    title: "Privado",
    base: 0,
    blocks: [{ type: "paragraph", content: "teste" }],
  });
  assert.equal(
    (
      await p.request.post(base + "sharing/" + privateDoc.doc, {
        data: { publish: true, version: 1 },
      })
    ).status(),
    404,
  );
  await p.request.delete(base + "chats/" + chat);
  assert.equal(
    (await g.request.get(new URL(again.path, base).href)).status(),
    404,
  );
  console.log("Publicação e rotas OK");
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
