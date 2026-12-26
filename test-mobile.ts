import sharp from "sharp";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
p.setDefaultTimeout(12000);
const button = (name: string) => p.getByRole("button", { name, exact: true });
try {
  const chat = crypto.randomUUID();
  const png = await sharp({
    create: { width: 400, height: 700, channels: 3, background: "#db6722" },
  })
    .png()
    .toBuffer();
  await p.route("**/session", (r) =>
    r.fulfill({ json: { owner: "teste", ttl: 1800000 } }),
  );
  await p.route("**/chats", (r) =>
    r.fulfill({ json: { id: r.request().postDataJSON().id } }),
  );
  const source = crypto.randomUUID(),
    result = crypto.randomUUID(),
    job = crypto.randomUUID();
  let complete = false;
  await p.route("**/workspace", (r) =>
    r.fulfill({
      json: {
        projects: [],
        chats: [{ id: chat }],
        events: [
          {
            id: crypto.randomUUID(),
            chat,
            image: source,
            body: "Imagem do teste",
            role: "assistant",
            status: "done",
          },
          ...(complete
            ? [
                {
                  id: job,
                  chat,
                  image: result,
                  parent: source,
                  body: "Edição",
                  role: "assistant",
                  status: "done",
                },
              ]
            : []),
        ],
      },
    }),
  );
  await p.route("**/image/*", (r) =>
    r.fulfill({ contentType: "image/png", body: png }),
  );
  await p.goto("http://127.0.0.1:3197");
  await button("Artefatos da conversa").waitFor();
  await p.evaluate(() => document.fonts.ready);
  const check = async () => {
    await p.waitForTimeout(350);
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(
            document.querySelectorAll(
              "main>header,.artifactHead,.composeField,.artifactBody>section,aside",
            ),
          ).every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    );
  };
  await check();
  await button("Menu").tap();
  await p.locator("aside").waitFor();
  await p.touchscreen.tap(375, 300);
  await p.locator("aside").waitFor({ state: "hidden" });
  await button("Anexar arquivos").tap();
  await button("Fechar").tap();
  await p.getByLabel("Mensagem", { exact: true }).fill("Oi");
  await p.keyboard.press("Enter");
  assert.equal(await p.locator("textarea").inputValue(), "Oi\n");
  await p.setViewportSize({ width: 390, height: 370 });
  await check();
  assert((await button("Enviar").boundingBox())!.y < 326);
  await p.locator("textarea").blur();
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [430, 932],
    [844, 390],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    console.log(width, height);
    await check();
    await button("Artefatos da conversa").tap();
    await button("Nova página HTML").tap();
    await p.locator("iframe").waitFor();
    await check();
    await button("Código").tap();
    await p.locator(".cm-content").waitFor();
    await button("Fechar").tap();
    await button("Artefatos da conversa").tap();
    await button("Novo documento").tap();
    await p.getByPlaceholder("Título do documento").waitFor();
    await check();
    await button("Fechar").tap();
  }
  await button("Menu").tap();
  await p.locator("nav button").first().tap();
  await p.locator(".photo").tap();
  await p.locator("canvas").first().tap();
  await button("Editar seleção").waitFor();
  await button("Desfazer").tap();
  await p
    .locator(".editField .dark")
    .filter({ hasText: "Editar imagem" })
    .waitFor();
  await button("Refazer").tap();
  await button("Editar seleção").waitFor();
  await p.setViewportSize({ width: 844, height: 390 });
  await check();
  await p.waitForTimeout(200);
  assert(
    await p
      .locator("canvas")
      .first()
      .evaluate(
        (el: HTMLCanvasElement) =>
          el.getContext("2d")!.getImageData(el.width / 2, el.height / 2, 1, 1)
            .data[3] > 0,
      ),
  );
  await p.setViewportSize({ width: 390, height: 844 });
  const mask = crypto.randomUUID();
  await p.route("**/upload", (r) => r.fulfill({ json: { id: mask } }));
  await p.route("**/image-edits", (r) => {
    complete = true;
    return r.fulfill({ json: { id: job } });
  });
  await p.getByLabel("Instrução de edição").fill("Ilumine a seleção");
  const request = p.waitForRequest((r) => r.url().endsWith("/image-edits"));
  await button("Editar seleção").tap();
  const payload = (await request).postDataJSON();
  assert.equal(payload.image, source);
  assert.equal(payload.mask, mask);
  assert.equal(payload.instruction, "Ilumine a seleção");
  await button("Comparar").tap();
  await p.getByLabel("Comparar antes e depois").fill("65");
  assert.equal(
    await p.locator(".comparator img").getAttribute("src"),
    "/image/" + source,
  );
  assert.equal(
    await p.locator(".drawing>img").getAttribute("src"),
    "/image/" + result,
  );
  await button("Editar").tap();
  await check();
  console.log("Navegação, teclado, editores e canvas após rotação OK");
} finally {
  await browser.close();
}
