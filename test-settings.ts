import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await browser.newPage();
const base = "http://127.0.0.1:3197";
p.setDefaultTimeout(6000);
const button = (name: string) => p.getByRole("button", { name, exact: true });
const toggle = p.getByRole("switch", { name: "Memória pessoal" });
const edit = p.getByLabel("O que devo lembrar?");
const errors: string[] = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await p.goto(base);
  await button("Configurações").click();
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  await button("Adicionar").click();
  await edit.fill("Gosto de jogar RPG");
  await button("Salvar").click();
  await button("Editar memória Gosto de jogar RPG").click();
  await edit.fill("Prefiro fantasia sombria");
  await button("Salvar").click();
  await button("Editar memória Prefiro fantasia sombria").waitFor();
  await p.waitForTimeout(300);
  await p.screenshot({ path: "/tmp/memory.png" });
  await toggle.click();
  await p.getByText(/A memória está desativada/).waitFor();
  await p.reload();
  await button("Configurações").click();
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  await button("Geral").click();
  await button("Modelo padrão").waitFor();
  await button("Memória").click();
  await p.setViewportSize({ width: 360, height: 740 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/tmp/memory360.png" });
  assert(
    await p
      .locator(".settings section")
      .evaluate((s) => s.scrollWidth <= s.clientWidth + 1),
  );
  await button("Excluir memória Prefiro fantasia sombria").click();
  await button("Excluir").click();
  await p.getByText("Nenhuma memória salva.").waitFor();
  await toggle.click();
  await button("Adicionar").waitFor();
  await button("Fechar configurações").click();
  assert.deepEqual(errors, []);
  console.log("Configurações, edição, opt-out persistente e mobile OK");
} finally {
  await browser.close();
}
