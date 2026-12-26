import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  for (const preference of ["no-preference", "reduce"] as const) {
    const page = await browser.newPage({ reducedMotion: preference });
    page.setDefaultTimeout(6000);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/session", (r) =>
      r.fulfill({ json: { owner: "teste", ttl: 1800000 } }),
    );
    await page.route("**/drive", (r) => r.fulfill({ json: [] }));
    await page.route("**/models", (r) => r.fulfill({ json: ["Modelo"] }));
    await page.route("**/workspace", (r) =>
      r.fulfill({ json: { chats: [], projects: [], events: [] } }),
    );
    await page.route("**/chats", (r) =>
      r.fulfill({ json: { id: r.request().postDataJSON().id } }),
    );
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/chat", async (r) => {
      await held;
      r.fulfill({ body: '{"text":"ok"}\n' });
    });
    await page.goto("http://127.0.0.1:3197");
    await button("Artefatos").click();
    await page.locator(".drive").waitFor();
    await page.locator(".selectionMark").first().waitFor();
    await button("Nova conversa").click();
    await page.getByLabel("Mensagem", { exact: true }).fill("Teste");
    await button("Enviar").click();
    await page.locator(".activity").waitFor();
    const animated = await page
      .locator(".dots>span")
      .first()
      .evaluate((e) => getComputedStyle(e).animationName);
    assert.equal(animated, preference === "reduce" ? "none" : "thinking");
    await page.waitForTimeout(350);
    if (preference === "reduce")
      assert.equal(
        await page.evaluate(
          () =>
            document.getAnimations().filter((a) => a.playState === "running")
              .length,
        ),
        0,
      );
    release();
    await page.locator(".activity").waitFor({ state: "hidden" });
    await button("Recolher").click();
    await page.locator("aside").waitFor({ state: "hidden" });
    await button("Menu").click();
    await button("Recolher").waitFor();
    const id = crypto.randomUUID();
    let status = "queued";
    await page.route("**/workspace", (r) =>
      r.fulfill({
        json: {
          chats: [{ id }],
          projects: [],
          events: [
            { id, chat: id, role: "assistant", body: "uma montanha", status },
          ],
        },
      }),
    );
    await page.route("**/cancel/*", (r) => {
      status = "cancelled";
      return r.fulfill({ json: { ok: true } });
    });
    await page.reload();
    await page.locator("nav button").first().click();
    await page.getByText("Na fila de imagens").waitFor();
    assert.equal(
      await page
        .locator(".imageMist")
        .evaluate((el) => getComputedStyle(el).animationName),
      preference === "reduce" ? "none" : "mistMove",
    );
    status = "running";
    await page.getByText("Gerando imagem").waitFor();
    await button("Cancelar geração").click();
    await page.getByText("Cancelado").waitFor();
    assert.deepEqual(errors, []);
    console.log(preference, "OK");
    await page.close();
  }
} finally {
  await browser.close();
}
