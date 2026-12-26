import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const page = await browser.newPage();
const base = "http://127.0.0.1:3197";
page.setDefaultTimeout(6000);
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
try {
  await page
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await page.goto(base);
  await button("Artefatos da conversa").click();
  await button("Nova página HTML").click();
  const frame = page.frameLocator("iframe");
  await frame.locator("body").evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await frame.getByText("Experimentar").click();
  await frame.getByText("Funcionou!").waitFor();
  assert.equal(await button("Prévia").getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(".cm-content").count(), 0);
  await button("Código").click();
  await page.locator(".cm-content").waitFor();
  await button("Prévia").click();
  await frame.getByText("Funcionou!").waitFor();
  await button("Código").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    `<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script><button>Iniciar</button><script>document.querySelector('button').onclick = function(){this.textContent="Three "+THREE.REVISION}</script>`,
  );
  await button("Prévia").click();
  await frame.getByText("Iniciar").click();
  await frame.getByText("Three 128").waitFor();
  await button("Dividido").click();
  assert((await page.locator(".cm-content span").count()) > 1);
  await button("Simular celular").click();
  await page.waitForFunction(
    () =>
      document.querySelector("iframe")!.getBoundingClientRect().width <= 390,
  );
  assert((await page.locator("iframe").boundingBox())!.width <= 390);
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    `<!doctype html><style>h1{color:red}</style><h1>Teste</h1><script>try{parent.document.body.innerHTML='falha'}catch{document.querySelector('h1').textContent='Isolado'}</script>`,
  );
  await frame.getByText("Isolado").waitFor();
  assert.equal(
    await frame.locator("h1").evaluate((el) => getComputedStyle(el).color),
    "rgb(255, 0, 0)",
  );
  await button("Salvar versão").click();
  await page.getByText("Versão 1 de 1").waitFor();
  assert.equal(await button("Prévia").getAttribute("aria-pressed"), "true");
  await frame.getByText("Isolado").waitFor();
  const download = page.waitForEvent("download");
  await button("Baixar HTML").click();
  assert((await download).suggestedFilename().endsWith(".html"));
  await button("Fechar").click();
  if (await button("Menu").isVisible()) await button("Menu").click();
  await button("Artefatos").click();
  await page.locator(".dt-html .tileName").first().click();
  await frame.getByText("Isolado").waitFor();
  assert.equal(await button("Prévia").getAttribute("aria-pressed"), "true");
  await button("Código").click();
  await page.locator(".pageTitle textarea").fill("Segunda versão");
  await button("Salvar versão").click();
  await page.getByText("Versão 2 de 2").waitFor();
  await button("Código").click();
  await button("Histórico de versões").click();
  await page.getByRole("dialog").getByText("Versão 1", { exact: true }).click();
  await frame.getByText("Isolado").waitFor();
  assert.equal(await button("Prévia").getAttribute("aria-pressed"), "true");
  assert.equal(
    await page.locator(".pageTitle textarea").inputValue(),
    "Minha página",
  );
  await button("Fechar").click();
  const chat = crypto.randomUUID();
  await page.route("**/workspace", (route) =>
    route.fulfill({
      json: {
        chats: [{ id: chat }],
        projects: [],
        events: [
          {
            id: crypto.randomUUID(),
            chat,
            role: "assistant",
            status: "done",
            body: "```python\nprint(42)\n```\n\n```html\n<h1>Exemplo</h1>\n```",
          },
        ],
      },
    }),
  );
  await page.reload();
  await page.locator("nav button").first().click();
  await page.locator(".hljs-number").first().waitFor();
  await page.route("**/chats", (r) => r.fulfill({ json: { id: chat } }));
  await button("Visualizar HTML").click();
  await frame.getByText("Exemplo").waitFor();
  assert.equal(await button("Prévia").getAttribute("aria-pressed"), "true");
  assert.deepEqual(errors, []);
  console.log(
    "HTML, CSS, JS, isolamento, edição, persistência, download e realce no chat OK",
  );
} finally {
  const r = await page.request.get(base + "/workspace");
  if (r.ok())
    for (const chat of (await r.json()).chats)
      await page.request.delete(base + "/chats/" + chat.id);
  await browser.close();
}
