import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const chart = {
  kind: "line",
  title: "Receita e despesas no semestre",
  unit: "R$",
  illustrative: true,
  insight: "Em junho, a receita superou as despesas em R$ 8.000.",
  columns: ["Mês", "Receita", "Despesas"],
  rows: [
    ["Jan", 12000, 9000],
    ["Fev", 15500, 11500],
    ["Mar", 14600, 10300],
    ["Abr", 19700, 12200],
    ["Mai", 18200, 13400],
    ["Jun", 23000, 15000],
  ],
};
let offered = false;
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    const b = (await req.json()) as any;
    if (!b.stream)
      return Response.json({
        id: "t",
        created: 1,
        model: "test",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "Finanças do semestre" },
            finish_reason: "stop",
          },
        ],
      });
    const prompt = JSON.stringify(b.messages);
    const follow =
      prompt.includes("Calcule a soma") &&
      !prompt.includes("participação dos canais");
    const result =
      follow && b.messages[0].content.includes("Answer the original question");
    if (follow) assert(prompt.includes("activeView"));
    const context = b.messages
      .flatMap((m: any) =>
        Array.isArray(m.content) ? m.content : [{ text: m.content }],
      )
      .find((v: any) => v.text?.includes("Saved references"));
    const id = context?.text.match(/"id":"([a-f0-9-]+)"/)?.[1];
    offered = b.tools.some(
      (t: any) =>
        t.function.name === "show_data" &&
        t.function.parameters.properties.kind.enum.includes("donut"),
    );
    const delta = result
      ? {
          role: "assistant",
          content: prompt.includes("103000")
            ? "Total verificado"
            : "Unexpected result",
        }
      : {
          role: "assistant",
          tool_calls: [
            {
              index: 0,
              id: "chart1",
              type: "function",
              function: follow
                ? {
                    name: "inspect_response",
                    arguments: JSON.stringify({
                      queries: [
                        {
                          id,
                          operation: "sum",
                          column: "Receita",
                          scope: "filtered",
                        },
                      ],
                    }),
                  }
                : { name: "show_data", arguments: JSON.stringify(chart) },
            },
          ],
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
                  finish_reason: i ? (result ? "stop" : "tool_calls") : null,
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
  const p = await browser.newPage({ hasTouch: true });
  p.setDefaultTimeout(6000);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    await page.locator("[name=email]").waitFor();
    if (await page.locator("[name=name]").count())
      await page.fill("[name=name]", "Test User");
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
  const errors: string[] = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message.slice(0, 150));
  });
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await draft.fill(
    "Mostre o desempenho do semestre em um gráfico de linhas com dados de exemplo.",
  );
  await draft.press("Enter");
  const card = p.locator(".plotReply > .plotCard").first();
  await card.locator("canvas").waitFor();
  assert(offered);
  await p.waitForTimeout(700);
  await card.screenshot({ path: "/tmp/forma-chart.png" });
  const download = async (name: string) => {
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      button(name).click(),
    ]);
    return Bun.file((await file.path())!);
  };
  assert((await (await download("Baixar PNG")).bytes())[0] === 137);
  await button("Dados").click();
  await card.getByRole("button", { name: "Receita", exact: true }).click();
  await card.getByRole("button", { name: "Receita", exact: true }).click();
  assert(
    (await card.locator("tbody tr").first().innerText()).includes("23.000"),
  );
  await button("Exportar").click();
  assert((await (await download("CSV")).text()).includes("23000"));
  await draft.fill("Calcule a soma da receita.");
  await draft.press("Enter");
  await p.getByText("Total verificado", { exact: true }).first().waitFor();
  await button("Gráfico").click();
  for (const kind of ["area", "stacked", "bars"]) {
    await card.locator("select").selectOption(kind);
    await card.locator("canvas").waitFor();
  }
  await button("Ampliar visualização").click();
  await p.locator("dialog.plotDialog canvas").waitFor();
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 360, height: 760 });
  await p.waitForTimeout(750);
  await p.screenshot({ path: "/tmp/forma-chart-mobile.png" });
  assert(await card.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await p.reload();
  await card.locator("canvas").waitFor();
  assert.equal(await card.locator("select").inputValue(), "line");
  chart.kind = "donut";
  chart.title = "Receita por canal";
  chart.columns = ["Canal", "Receita"];
  chart.insight = "";
  chart.rows = [
    ["Loja", 4000],
    ["Site", 8000],
    ["Outros", 2000],
  ];
  await draft.fill("Mostre a participação dos canais.");
  await button("Enviar").click();
  const latest = p.locator(".plotReply > .plotCard").last();
  await p.getByText("Receita por canal", { exact: true }).waitFor();
  await latest.locator("canvas").waitFor();
  await p.waitForTimeout(650);
  await latest.screenshot({ path: "/tmp/forma-donut.png" });
  const ring = await latest.locator("canvas").first().boundingBox();
  assert(ring);
  await p.touchscreen.tap(
    ring.x + ring.width / 2 + 75,
    ring.y + ring.height / 2,
  );
  await p.waitForTimeout(350);
  await latest.screenshot({ path: "/tmp/forma-tap.png" });
  chart.kind = "scatter";
  chart.title = "Temperatura e resultado";
  chart.columns = ["Temperatura (°C)", "Resultado"];
  chart.rows = [
    [0, 0],
    [1, 200],
    [3, -140],
    [4, 295],
    [6, 500],
    [8, -30],
  ];
  await draft.fill("Compare a temperatura com o resultado financeiro.");
  await button("Enviar").click();
  await p.getByText(chart.title, { exact: true }).waitFor();
  await latest.locator("canvas").waitFor();
  await p.waitForTimeout(700);
  assert.equal(await latest.locator("select").inputValue(), "scatter");
  assert.equal(await latest.locator("option[value=donut]").count(), 0);
  await latest.screenshot({ path: "/tmp/forma-scatter.png" });
  await latest.getByRole("button", { name: "Dados" }).click();
  await latest.getByText("R$ -140", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Gráficos, trocas, exportação, histórico e mobile OK");
} finally {
  mock.stop(true);
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
