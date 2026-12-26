import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  await p.route("**/models", (r) =>
    r.fulfill({ json: ["Modelo A", "Modelo B"] }),
  );
  await p.route("**/workspace", (r) =>
    r.fulfill({ json: { events: [], projects: [], chats: [] } }),
  );
  await p.route("**/chats", (r) =>
    r.fulfill({ json: { id: r.request().postDataJSON().id } }),
  );
  await p.route("**/chat", (r) => r.fulfill({ body: '{"text":"OK"}\n' }));
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await p.goto("http://127.0.0.1:3197");
  await p.locator(".effortTrigger:enabled").waitFor();
  await p.evaluate(() => localStorage.setItem("forma.effort.Modelo A", "low"));
  await p.reload();
  await click("Esforço de raciocínio: Baixo");
  assert.equal(
    await p.evaluate(() => localStorage.getItem("forma.effort.Modelo A")),
    null,
  );
  await p.getByRole("slider").press("End");
  await click("Concluir");
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await click("Esforço de raciocínio: Alto");
  await click("Concluir");
  await click("Modelo");
  await click("Modelo B");
  await p.setViewportSize({ width: 360, height: 740 });
  await click("Esforço de raciocínio: Auto");
  await click("Médio");
  await click("Concluir");
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  await p.reload();
  await p.locator(".model").getByText("Modelo B").waitFor();
  await p.getByLabel("Esforço de raciocínio: Médio").waitFor();
  await p.locator("textarea").fill("Teste");
  const request = p.waitForRequest("**/chat");
  await click("Enviar");
  assert.equal((await request).postDataJSON().effort, undefined);
  console.log("Slider, persistência por modelo e envio no mobile OK");
} finally {
  await browser.close();
}
