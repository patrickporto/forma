import sharp from "sharp";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await browser.newPage();
const base = "http://127.0.0.1:3197";
const chat = crypto.randomUUID();
const btn = (name: string) => p.getByRole("button", { name, exact: true });
const dialog = p.getByRole("dialog");
p.setDefaultTimeout(5500);
async function post(path: string, data: any) {
  const res = await p.request.post(base + path, { data });
  assert(res.ok(), await res.text());
  return res.json();
}
async function folder(name: string) {
  await btn("Nova pasta").click();
  await dialog.getByLabel("Nome da pasta").fill(name);
  await dialog.getByRole("button", { name: "Criar pasta" }).click();
  await btn(name).waitFor();
}
try {
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await p.goto(base);
  await btn("Artefatos").waitFor();
  await post("/chats", { id: chat, temporary: false });
  for (const title of [
    "Caderno de viagem",
    "Planejamento editorial",
    "Briefing",
  ]) {
    await post("/docs", {
      chat,
      title,
      base: 0,
      blocks: [
        {
          type: "paragraph",
          content:
            "Uma referência para a próxima campanha de comunicação, com ideias e recursos compartilhados.",
        },
      ],
    });
  }
  await p.reload();
  await btn("Artefatos").click();
  await folder("Estúdio");
  await btn("Estúdio").click();
  await folder("Referências");
  await btn("Referências").click();
  const items = await (await p.request.get(base + "/drive")).json();
  const root = items.find((i: any) => i.name === "Estúdio"),
    child = items.find((i: any) => i.name === "Referências");
  assert.equal(
    (
      await p.request.post(base + "/drive", {
        data: { action: "move", ids: [root.id], parent: child.id },
      })
    ).status(),
    409,
  );
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await otherPage.goto(base);
  await otherPage
    .getByRole("button", { name: "Artefatos", exact: true })
    .waitFor();
  assert.deepEqual(await (await other.request.get(base + "/drive")).json(), []);
  assert.equal(
    (
      await other.request.post(base + "/drive", {
        data: { action: "delete", ids: [root.id] },
      })
    ).status(),
    409,
  );
  await other.close();
  const png = await sharp({
    create: { width: 100, height: 70, channels: 3, background: "#bf8522" },
  })
    .png()
    .toBuffer();
  await p.locator(".drive input[type=file]").setInputFiles([
    {
      name: "Roteiro.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("início ".repeat(100) + "jabuticaba"),
    },
    { name: "Foto.png", mimeType: "image/png", buffer: png },
  ]);
  await btn("Foto.png").waitFor();
  await p.getByLabel("Buscar artefatos").fill("jabuticaba");
  await p
    .locator(".dt-file")
    .getByText("Roteiro.txt", { exact: true })
    .waitFor();
  await btn("Limpar filtros").click();
  const imported = await (await p.request.get(base + "/drive")).json();
  const group = imported.filter((i: any) => i.parent === child.id);
  assert.equal(group.length, 2);
  await post("/drive", { action: "delete", ids: group.map((i: any) => i.id) });
  for (const item of group)
    assert.equal(
      (
        await p.request.get(
          base + (item.kind === "image" ? "/image/" : "/files/") + item.id,
        )
      ).status(),
      404,
    );
  await p.request.delete(base + "/chats/" + group[0].chat);
  await p.reload();
  await btn("Artefatos").click();

  await folder("Pesquisa");
  await btn("Opções de Briefing").click();
  await p.getByRole("menuitem",{name:"Renomear",exact:true}).click();
  await dialog.getByLabel("Nome", { exact: true }).fill("Identidade visual");
  await btn("Salvar").click();
  await btn("Selecionar Identidade visual").click();
  await btn("Selecionar Planejamento editorial").click();
  await btn("Tags seleção").click();
  await dialog.getByLabel("Nova tag").fill("Design, Revisão");
  await btn("Salvar tags").click();
  await p.locator(".driveTag").first().waitFor();
  await btn("Favorito Identidade visual").click();
  await p.locator(".tileStar[aria-pressed=true]").waitFor();
  await p.waitForTimeout(380);
  await p.screenshot({ path: "/tmp/drive-look.png" });
  await btn("Opções de Identidade visual").click();
  await p.getByRole("menuitem",{name:"Mover para",exact:true}).click();
  await btn("Estúdio / Referências").click();
  await btn("Identidade visual").waitFor({ state: "hidden" });
  await p
    .locator(".tileContent")
    .filter({ hasText: "Caderno de viagem" })
    .dragTo(p.locator(".dt-folder").filter({ hasText: "Pesquisa" }));
  await btn("Caderno de viagem").waitFor({ state: "hidden" });
  await btn("Favoritos").click();
  await btn("Identidade visual").waitFor();
  await btn("Limpar filtros").click();
  await btn("Lista").click();
  await p.getByLabel("Buscar artefatos").fill("revisao");
  await btn("Identidade visual").waitFor();
  await p.setViewportSize({ width: 360, height: 740 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/tmp/drive-mobile.png" });
  assert(
    await p
      .locator(".drive")
      .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await btn("Limpar filtros").click();
  await btn("Estúdio").click();
  await btn("Referências").click();
  await btn("Opções de Identidade visual").click();
  await p.getByRole("menuitem",{name:"Excluir",exact:true}).click();
  await dialog.getByRole("button", { name: "Excluir", exact: true }).click();
  await btn("Identidade visual").waitFor({ state: "hidden" });
  await btn("Meus artefatos").click();
  await btn("Opções de Pesquisa").click();
  await p.getByRole("menuitem",{name:"Excluir",exact:true}).click();
  await dialog.getByRole("button", { name: "Excluir", exact: true }).click();
  await btn("Caderno de viagem").waitFor();
  console.log(
    "Pastas, aninhamento, renomeação, tags em lote, favoritos, busca, arrastar, exclusão e mobile OK",
  );
} finally {
  await p.request.delete(base + "/chats/" + chat);
  const res = await p.request.get(base + "/drive");
  if (res.ok()) {
    const ids = (await res.json())
      .filter(
        (i: any) =>
          i.kind === "folder" &&
          ["Estúdio", "Pesquisa", "Referências"].includes(i.name),
      )
      .map((i: any) => i.id);
    if (ids.length) await post("/drive", { action: "delete", ids });
  }
  await browser.close();
}
