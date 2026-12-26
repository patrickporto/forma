import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  for (const width of [1280, 320]) {
    const p = await browser.newPage({ viewport: { width, height: 740 } });
    p.setDefaultTimeout(6000);
    const button = (name: string) =>
      p.getByRole("button", { name, exact: true });
    let body: any;
    await p.route("**/models", (r) => r.fulfill({ json: ["test"] }));
    await p.route("**/chats", (r) =>
      r.fulfill({ json: r.request().postDataJSON() }),
    );
    await p.route("**/chat", (r) => {
      body = r.request().postDataJSON();
      return r.fulfill({ body: '{"stage":"ok"}\n' });
    });
    await p.goto("http://127.0.0.1:3197");
    const draft = p.getByLabel("Mensagem", { exact: true });
    await draft.fill("Floresta");
    await button("Criar imagem").click();
    assert.equal(await draft.inputValue(), "Floresta");
    await button("Sair do modo de imagem").click();
    assert.equal(await draft.inputValue(), "Floresta");
    await button("Criar imagem").click();
    await button("Proporção da imagem").click();
    await button("9:16").click();
    await button("Estilo da imagem").click();
    await button("Aquarela").click();
    assert(
      await p
        .locator(".composer")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await p.screenshot({ path: "/tmp/create" + width + ".png" });
    await button("Gerar imagem").click();
    await button("Criar imagem").waitFor();
    assert.deepEqual(body.creation, {
      style: "watercolor",
      aspectRatio: "9:16",
    });
    assert.equal(body.text, "Floresta");
    await p.close();
  }
  console.log("Modo de imagem desktop e mobile OK");
} finally {
  await browser.close();
}
