import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await browser.newPage();
const button = (name: string) => p.getByRole("button", { name, exact: true });
const base = "http://127.0.0.1:3197";
p.setDefaultTimeout(6500);
try {
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await p.goto(base);
  await p.locator("aside").getByRole("button", {name:"Projetos", exact:true}).click();
  await button("Novo projeto").click();
  await p.getByLabel("Nome do projeto").fill("Crônicas de Eldara");
  await p
    .getByLabel("Descrição")
    .fill("Campanha de RPG em um mundo de fantasia sombria.");
  await p
    .getByLabel("Instruções do projeto")
    .fill("Mantenha o tom misterioso e narre em terceira pessoa.");
  await p
    .getByRole("dialog")
    .getByText("Criar projeto", { exact: true })
    .last()
    .click();
  await p.locator(".projectHome").waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/tmp/proj.png" });
  await button("Editar projeto").click();
  await p.getByLabel("Nome do projeto").fill("Eldara");
  await button("Salvar alterações").click();
  await p.getByRole("heading", { name: "Eldara" }).waitFor();
  await p.reload();
  await p.locator("aside").getByRole("button", {name:"Projetos", exact:true}).click();
  await p.getByLabel("Buscar projetos").fill("eldara");
  await p.locator(".projectGrid button").click();
  await p
    .locator(".projectContext")
    .getByText(/Mantenha/)
    .waitFor();
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 740 });
    await p.waitForTimeout(400);
    if (await button("Recolher").isVisible()) await button("Recolher").click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: "/tmp/proj" + width + ".png" });
    assert(
      await p
        .locator(".projectHome")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await button("Editar projeto").click();
  await button("Excluir projeto").click();
  await p.locator("dialog .danger").click();
  await p.getByText("Um espaço para cada ideia").waitFor();
  console.log("Projetos OK");
} finally {
  const r = await p.request.get(base + "/workspace");
  if (r.ok())
    for (const item of (await r.json()).projects)
      if (["Crônicas de Eldara", "Eldara"].includes(item.name))
        await p.request.delete(base + "/projects/" + item.id);
  await browser.close();
}
