let titles = 0;
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
let history = "",
  turn = 0,
  offered = false;
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    if (new URL(req.url).pathname === "/search")
      return Response.json({
        results: [
          {
            title: "Paletas de cores",
            url: "https://example.com/paletas",
            content: "Usando cores frias",
          },
        ],
      });
    const b = (await req.json()) as any;
    if (!b.stream) {
      if (!b.messages[0].content.startsWith("Extract durable")) titles++;
      await Bun.sleep(400);
      return Response.json({
        id: "t",
        created: 1,
        model: "test",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: '"Escolha de estilo visual"',
            },
            finish_reason: "stop",
          },
        ],
      });
    }
    history = JSON.stringify(b.messages);
    offered = b.tools.some((t: any) => t.function.name === "ask_choices");
    turn++;
    const delta =
      turn <= 2
        ? {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: "call" + turn,
                type: "function",
                function: {
                  name: "ask_choices",
                  arguments: JSON.stringify({
                    question: turn === 1 ? "Qual estilo?" : "Quais cores?",
                    multiple: turn === 2,
                    options:
                      turn === 1 ? ["Clássico", "Moderno"] : ["Azul", "Verde"],
                  }),
                },
              },
            ],
          }
        : {
            role: "assistant",
            content:
              turn === 4 ? "Cores frias [1]. `[2]` [999]" : "Tudo certo.",
          };
    return new Response(
      [delta, {}]
        .map(
          (d, i) =>
            "data: " +
            JSON.stringify({
              id: "a",
              model: "test",
              choices: [
                {
                  index: 0,
                  delta: d,
                  finish_reason: i ? (turn <= 2 ? "tool_calls" : "stop") : null,
                },
              ],
            }) +
            "\n\n",
        )
        .join("") + "data: [DONE]\n\n",
      { headers: { "Content-Type": "text/event-stream" } },
    );
  },
});
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      MODELS: "test",
      LLM_URL: mock.url.href,
      LLM_KEY: "",
      EMBEDDING_MODEL: "",
    },
    stdout: "pipe",
  });
let server = start();
const address = async () =>
  new TextDecoder()
    .decode((await server.stdout.getReader().read()).value)
    .trim();
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  let base = await address();
  const p = await browser.newPage();
  p.setDefaultTimeout(6000);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    if (await page.locator("[name=name]").count()) await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.locator('[aria-label="Configurações"]').first().waitFor();
  }
  await p
    .context()
    .addCookies([{ name: "forma_language", value: "pt-BR", url: base }]);
  await p.goto(base);
  assert.equal((await p.request.get(base + "workspace")).status(), 401);
  await submit(p, "admin@example.org");
  const draft = p.getByLabel("Mensagem", { exact: true });
  await draft.fill("Ajude a escolher");
  await draft.press("Enter");
  const card = p.locator(".choiceCard");
  await card.waitFor();
  assert(offered);
  await p.locator(".chatline").getByText("Escolha de estilo visual").waitFor();
  await draft.fill("Meu rascunho");
  await card.getByText("Clássico").click();
  await card.getByText("Moderno").click();
  assert.equal(await card.locator("[aria-pressed=true]").count(), 1);
  await card.getByLabel("Enviar resposta").click();
  await card.getByText("Quais cores?").waitFor();
  assert(history.includes("Qual estilo?") && history.includes("Moderno"));
  assert.equal(await draft.inputValue(), "Meu rascunho");
  await p.setViewportSize({ width: 360, height: 760 });
  await card.getByText("Azul").click();
  await card.getByText("Verde").click();
  await card.locator("input").fill("tons claros");
  assert(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await card.getByLabel("Enviar resposta").click();
  await p.getByText("Tudo certo.").waitFor();
  assert(history.includes("Azul; Verde; tons claros"));
  assert.equal(await p.locator(".choiceHistory").count(), 2);
  assert.equal(titles, 1);
  const workspace = await (await p.request.get(base + "workspace")).json();
  assert.equal(workspace.chats[0].title, "Escolha de estilo visual");
  await p.request.post(base + "instance", {
    data: { web: "searxng", webUrl: mock.url.origin },
  });
  await p.reload();
  await p.getByRole("button", { name: "Pesquisar na web" }).click();
  await draft.fill("Como escolher uma paleta?");
  await p.getByRole("button", { name: "Enviar", exact: true }).click();
  const source = p.locator(".webSources a").first();
  await source.waitFor();
  assert.equal(
    await source.getAttribute("href"),
    "https://example.com/paletas",
  );
  assert(history.includes("Usando cores frias"));
  await p.locator(".citationMark").last().click();
  await p
    .locator(".evidenceDialog blockquote")
    .filter({ hasText: "Usando cores frias" })
    .waitFor();
  assert.equal(
    await p.locator(".evidenceDialog a").getAttribute("href"),
    "https://example.com/paletas",
  );
  await p.locator(".evidenceDialog header button").click();
  await p.locator(".evidenceDialog").waitFor({ state: "detached" });
  assert.equal(await p.locator(".missingCitation").count(), 1);
  assert.equal(await p.locator(".citationMark").count(), 1);
  assert(
    await p
      .locator(".composeField")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await p
    .getByRole("button", { name: "Copiar resposta", exact: true })
    .last()
    .waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: "/tmp/websource-mobile.png" });
  const copy = await p
    .getByRole("button", { name: "Copiar resposta", exact: true })
    .last()
    .boundingBox();
  const composer = await p.locator(".composer").boundingBox();
  assert(copy && composer && copy.y + copy.height <= composer.y + 1);
  console.log("Choices, título e pesquisa web OK");
} finally {
  mock.stop(true);
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
