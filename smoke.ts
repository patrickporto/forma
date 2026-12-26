import { chromium } from "playwright";
import assert from "node:assert/strict";
import sharp from "sharp";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const image = crypto.randomUUID();
  const png = await sharp({
    create: { width: 800, height: 500, channels: 3, background: "#ee6633" },
  })
    .png()
    .toBuffer();
  const chat = crypto.randomUUID();
  await page.route("**/session", (r) =>
    r.fulfill({ json: { owner: "teste", ttl: 1800000 } }),
  );
  await page.route("**/workspace", (r) =>
    r.fulfill({
      json: {
        projects: [],
        chats: [{ id: chat }],
        events: [
          {
            id: crypto.randomUUID(),
            chat,
            role: "assistant",
            status: "done",
            body: "Teste",
            image,
          },
        ],
      },
    }),
  );
  await page.route("**/models", (r) => r.fulfill({ json: ["Teste"] }));
  await page.route("**/image/*", (r) =>
    r.fulfill({ contentType: "image/png", body: png }),
  );
  await page.route("**/upload", (r) =>
    r.fulfill({ json: { id: crypto.randomUUID() } }),
  );
  await page.goto("http://127.0.0.1:3197");
  await page.locator("nav button").first().click();
  await page.locator(".photo").first().click();
  await page.waitForSelector("canvas");
  const b = await page.locator("canvas").first().boundingBox();
  assert(b);
  await page.mouse.move(b.x + 80, b.y + 80);
  await page.mouse.down();
  await page.mouse.move(b.x + 110, b.y + 120, { steps: 10 });
  await page.mouse.up();
  await page.getByText("Editar seleção").click();
  await page.getByText("Área selecionada").waitFor();
  assert.deepEqual(errors, []);
  console.log("Canvas OK");
} finally {
  await browser.close();
}
