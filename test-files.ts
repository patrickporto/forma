import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const page = await b.newPage();
const base = "http://127.0.0.1:3197";
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(9000);
try {
  await page.setContent(
    "<h1>Projeto Jacaranda</h1><p>O codigo do projeto e AZUL-587.</p>",
  );
  const pdf = await page.pdf();
  await page
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await page.goto(base);
  await button("Anexar arquivos").click();
  await page
    .locator("input[type=file]")
    .setInputFiles([
      { name: "plano.pdf", mimeType: "application/pdf", buffer: pdf },
    ]);
  await button("Remover plano.pdf").waitFor();
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(
      new File(["Nota de teste"], "notas.txt", { type: "text/plain" }),
    );
    data.items.add(
      new File(["nome,valor\na,23"], "tabela.csv", { type: "text/csv" }),
    );
    return data;
  });
  await page.dispatchEvent("main", "dragover", { dataTransfer: transfer });
  await page.locator(".dropOverlay").waitFor();
  await page.dispatchEvent("main", "drop", { dataTransfer: transfer });
  await button("Remover tabela.csv").click();
  await button("Remover notas.txt").waitFor();
  await page
    .locator("textarea")
    .fill("Qual o código do projeto no PDF? Responda somente o código.");
  await button("Enviar").click();
  await page.locator(".fileLink").first().waitFor();
  await page.locator(".markdown").first().waitFor({ timeout: 180000 });
  const answer = await page.locator(".markdown").first().innerText();
  assert(answer.includes("AZUL-587"), answer.slice(0, 150));
  await page.reload();
  await button("Artefatos").click();
  await page.locator(".dt-file .tileName").first().waitFor();
  assert.equal(await page.locator(".dt-file .tileName").count(), 2);
  const url =
    base +
    (await page
      .locator(".dt-file .tileName")
      .filter({ hasText: "plano.pdf" })
      .getAttribute("href"));
  const result = await page.request.get(url);
  assert.deepEqual(await result.body(), pdf);
  const other = await b.newContext();
  assert.equal((await other.request.get(url)).status(), 401);
  await other.close();
  assert.deepEqual(errors, []);
  console.log("PDF, drag and drop, remoção, modelo e download OK");
} finally {
  const r = await page.request.get(base + "/workspace");
  if (r.ok())
    for (const c of (await r.json()).chats)
      await page.request.delete(base + "/chats/" + c.id);
  await b.close();
}
