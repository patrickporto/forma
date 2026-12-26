import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(4000);
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => {
    errors.push(d.message());
    void d.dismiss();
  });
  await p.goto("http://127.0.0.1:3197");
  await p.getByRole("button", { name: "Criar projeto" }).click();
  const dialog = p.getByRole("dialog");
  await dialog.getByLabel("Nome do projeto").fill("Exemplo");
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  p.on("filechooser", () => errors.push("Seletor do sistema inesperado"));
  for (const name of ["Modelo", "Anexar arquivos"]) {
    await p.getByRole("button", { name, exact: true }).click();
    await p.getByRole("dialog", { name, exact: true }).waitFor();
    await p.keyboard.press("Escape");
  }
  await p.getByRole("button", { name: "Artefatos da conversa" }).click();
  await p.getByRole("button", { name: "Novo documento" }).click();
  await p.getByPlaceholder("Título do documento").fill("Teste local");
  await p
    .locator("[contenteditable=true]")
    .first()
    .pressSequentially("## Texto inicial");
  await p.keyboard.press("Enter");
  await p.keyboard.press("Control+b");
  await p.keyboard.type("Importante");
  await p.getByText("Salvar versão").click();
  await p.getByText("Versão 1 de 1").waitFor();
  assert.equal(await p.locator(".composer .docbar").count(), 0);
  assert(await p.locator("textarea").isEditable());
  const pane = p.locator(".artifacts");
  const oldSize = (await pane.boundingBox())!.width;
  await p
    .getByRole("separator", { name: "Largura do painel" })
    .press("ArrowLeft");
  assert((await pane.boundingBox())!.width > oldSize);
  await p.getByRole("button", { name: "Expandir painel" }).click();
  assert.equal((await pane.boundingBox())!.width, p.viewportSize()!.width);
  await p.getByRole("button", { name: "Reduzir painel" }).click();
  await p.getByPlaceholder("Título do documento").fill("Rascunho");
  await p.getByRole("button", { name: "Fechar", exact: true }).click();
  await dialog.getByText("Cancelar").click();
  assert.equal(
    await p.getByPlaceholder("Título do documento").inputValue(),
    "Rascunho",
  );
  await p.getByRole("button", { name: "Fechar", exact: true }).click();
  await dialog.getByText("Descartar", { exact: true }).click();
  await p.locator(".artifacts").waitFor({ state: "hidden" });
  await p.getByRole("button", { name: "Artefatos da conversa" }).click();
  await p.locator(".artifactList .artifactLink").first().click();
  await p.getByRole("button", { name: "Todos os artefatos" }).click();
  await p.locator(".artifactList .artifactLink").first().click();
  await p
    .locator(".revisionBar .picker")
    .getByText("Versão 1 · Atual")
    .waitFor();
  assert.match(await p.locator(".paper").innerText(), /Texto inicial/);
  await p.getByText("Salvar versão").click();
  await p.locator(".doc").nth(1).waitFor();
  await p.reload();
  await p.getByRole("button", { name: "Artefatos", exact: true }).click();
  await p.locator(".drive").getByText("Versão 2", { exact: true }).click();
  await p.getByRole("dialog").getByText("Versão 1", { exact: true }).click();
  await p.locator(".revisionBar .picker").getByText("Versão 1").click();
  await p.getByRole("dialog").getByText("Versão 2 · Atual").click();
  await p.locator(".revisionBar .picker").getByText("Versão 2 · Atual").waitFor();
  await p.getByRole("button", { name: "Fechar", exact: true }).click();
  await p.getByRole("button", { name: "Artefatos da conversa" }).click();
  await p.locator(".artifactList .artifactLink").first().click();
  await p.locator('.paper [data-content-type="heading"]').waitFor();
  assert.equal(
    await p.locator(".paper strong").first().innerText(),
    "Importante",
  );
  await p.getByRole("button", { name: "Fechar", exact: true }).click();
  if (await p.getByRole("button", { name: "Menu", exact: true }).isVisible())
    await p.getByRole("button", { name: "Menu", exact: true }).click();
  await p.locator("nav button").first().click({ button: "right" });

  await p.getByText("Apagar conversa").click();
  await dialog.getByText("Cancelar").click();
  await p.getByText("Apagar conversa").click();
  await dialog.getByRole("button", { name: "Apagar", exact: true }).click();
  await p.getByText("Suas conversas aparecerão aqui.").waitFor();
  await p.getByText("Conversa temporária").click();
  await p.locator(".expiry").waitFor();
  const chat = crypto.randomUUID();
  await p.route("**/workspace", (r) =>
    r.fulfill({
      json: {
        chats: [{ id: chat }],
        projects: [],
        events: Array.from({ length: 2000 }, (_, i) => ({
          id: crypto.randomUUID(),
          chat,
          role: i % 2 ? "assistant" : "user",
          body: "Mensagem " + i,
          status: "done",
        })),
      },
    }),
  );
  await p.reload();
  if (await p.getByRole("button", { name: "Menu", exact: true }).isVisible())
    await p.getByRole("button", { name: "Menu", exact: true }).click();
  await p.locator("nav button").first().click();
  await p.getByText("Mensagem 1999", { exact: true }).waitFor();
  const count = await p.locator(".user,.assistant").count();
  assert(count < 100);
  console.log(count, "de 2000 mensagens no DOM");
  assert.deepEqual(errors, []);
  console.log("Documento, revisão, menu, exclusão e modo temporário OK");
} finally {
  await b.close();
}
