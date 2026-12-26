import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await browser.newPage();
const base = "http://127.0.0.1:3197";
const button = (name: string) => p.getByRole("button", { name, exact: true });
p.setDefaultTimeout(6000);
let chat = "";
try {
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await p.goto(base);
  await button("Iniciar conversa temporária").click();
  await p.getByRole("heading", { name: "Conversa temporária" }).waitFor();
  assert.equal(await p.locator(".ideas").count(), 0);
  await button("Como funciona").click();
  await button("Entendi").click();
  for (const width of [1280, 390, 320]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 800 });
    await p.waitForTimeout(350);
    await p.screenshot({ path: "/tmp/temp" + width + ".png" });
    assert(
      await p
        .locator("main>header")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  await button("Artefatos da conversa").click();
  const creating = p.waitForResponse(
    (r) => r.url().endsWith("/chats") && r.request().method() === "POST",
  );
  await button("Nova página HTML").click();
  chat = (await (await creating).json()).id;
  await button("Salvar versão").click();
  await p.getByText("Versão 1 de 1").waitFor();
  await button("Fechar").click();
  await p.locator(".tempNote").filter({ hasText: "Expira às" }).waitFor();
  const work = async (id?: string) =>
    (
      await p.request.get(base + "/workspace", {
        headers: id ? { "X-Temporary-Chat": id } : {},
      })
    ).json();
  assert(!(await work()).chats.some((c: any) => c.id === chat));
  assert(!(await work()).events.some((c: any) => c.chat === chat));
  assert((await work(chat)).events.some((c: any) => c.chat === chat && c.doc));
  await button("Encerrar conversa temporária").click();
  await button("Cancelar").click();
  await button("Encerrar conversa temporária").click();
  await button("Encerrar e apagar").click();
  await button("Iniciar conversa temporária").waitFor();
  assert(!(await work(chat)).chats.some((c: any) => c.id === chat));
  await p.route("**/chats", async (route) => {
    const result = await route.fetch();
    const data = await result.json();
    chat = data.id;
    await route.fulfill({
      response: result,
      json: { ...data, expires: Date.now() + 1300 },
    });
  });
  await button("Iniciar conversa temporária").click();
  await button("Artefatos da conversa").click();
  await button("Nova página HTML").click();
  await p
    .getByRole("dialog", { name: "Conversa temporária encerrada" })
    .waitFor();
  await button("Entendi").click();
  await p.getByRole("heading", { name: "Conversa temporária" }).waitFor();
  assert.equal(await p.locator("iframe").count(), 0);
  assert.equal(
    await button("Encerrar conversa temporária").getAttribute("aria-pressed"),
    "true",
  );
  console.log("Modo temporário, isolamento, encerramento e expiração OK");
} finally {
  if (chat) await p.request.delete(base + "/chats/" + chat);
  await browser.close();
}
