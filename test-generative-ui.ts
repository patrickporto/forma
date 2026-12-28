import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
let previous = "";
let offered = false;
let count = 0;
const first = {
  type: "metrics",
  items: [
    { label: "Budget", value: "$120", note: "Example" },
    { label: "Time", value: "3 days" },
  ],
};
const blocks = [
  first,
  {
    type: "diagram",
    title: "Pipeline",
    code: "flowchart LR\nA[Client] --> B[Azure]",
  },
  {
    type: "markdown",
    text: "**Steps** with $x^2$ and [docs](https://example.org)",
  },
  { type: "checklist", title: "Release", items: ["Run tests", "Deploy"] },
  {
    type: "details",
    title: "Guide",
    items: [{ label: "Instructions", text: "Use **staging** first." }],
  },
  {
    type: "data",
    data: {
      kind: "table",
      title: "Sample",
      columns: ["A", "B"],
      rows: [
        ["One", 2],
        ["São Paulo", 3],
      ],
    },
  },
  {
    type: "comparison",
    title: "Plans",
    options: ["Starter", "Plus", "Pro"],
    criteria: [
      { label: "Cost", values: ["Free", "$10", "$20"] },
      { label: "Support", values: ["Email", "Email", "Email"] },
    ],
  },
  {
    type: "timeline",
    title: "Rollout",
    items: [
      { when: "Week 1", label: "Prepare", detail: "Check dependencies" },
      { when: "Week 2", label: "Launch" },
    ],
  },
  { type: "suggestions", items: ["Show code"] },
];
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    const b = (await req.json()) as any;
    if (!b.stream)
      return Response.json({
        id: "t",
        model: "test",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: b.messages[0].content.startsWith("Extract durable")
                ? '{"facts":[]}'
                : "Release plan",
            },
            finish_reason: "stop",
          },
        ],
      });
    offered = b.tools.some((t: any) => t.function.name === "render_ui");
    previous = JSON.stringify(b.messages);
    const isUI = count++ === 0;
    const deltas = isUI
      ? [
          { role: "assistant", reasoning_content: "PRIVATE_TEST_MARKER" },
          { content: "<summ" },
          {
            content:
              "ary>**Release criteria**\n\n1. Run `bun test`.\n2. Check the results.</summary>Here is the plan.",
          },
          {
            tool_calls: [
              {
                index: 0,
                id: "c",
                type: "function",
                function: {
                  name: "render_ui",
                  arguments: '{"blocks":[' + JSON.stringify(first) + ",",
                },
              },
            ],
          },
          {
            tool_calls: [
              {
                index: 0,
                function: {
                  arguments: JSON.stringify(blocks.slice(1)).slice(1) + "}",
                },
              },
            ],
          },
          {},
        ]
      : [
          { role: "assistant", content: "**Working**\n\n" },
          {
            content:
              "```js\nconst a = 1;\n```\n\n```mermaid\ngraph LR\n  A --> B\n```\n\n```html\n<h1>Hi</h1>\n```",
          },
          {},
        ];
    return new Response(
      new ReadableStream({
        async start(controller) {
          const emit = (s: string) =>
            controller.enqueue(new TextEncoder().encode("data: " + s + "\n\n"));
          if (isUI) await Bun.sleep(1800);
          for (const [i, delta] of deltas.entries()) {
            emit(
              JSON.stringify({
                id: "resp",
                model: "test",
                choices: [
                  {
                    index: 0,
                    delta,
                    finish_reason:
                      i === deltas.length - 1
                        ? isUI
                          ? "tool_calls"
                          : "stop"
                        : null,
                  },
                ],
              }),
            );
            if (isUI && i === 0) await Bun.sleep(1300);
            if (i === (isUI ? 3 : 0)) await Bun.sleep(750);
          }
          emit("[DONE]");
          controller.close();
        },
      }),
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
    await page.locator("[name=email]").waitFor();
    if (await page.locator("[name=name]").count())
      await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.locator('[aria-label="Settings"]').first().waitFor();
  }
  p.on("pageerror", (e) =>
    console.error("page error", e.message.slice(0, 150)),
  );
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 180));
  });
  try {
    await p.goto(base);
    await submit(p, "admin@example.org");
    const field = p.locator("textarea[aria-label=Message]");
    await p.evaluate(() => {
      const original = window.fetch.bind(window);
      window.fetch = async (...args) => {
        const res = await original(...args);
        if (new URL(res.url).pathname === "/chat")
          (window as any).chatStream = res.clone().text();
        return res;
      };
    });
    await p.setViewportSize({ width: 390, height: 598 });
    await field.fill("Explain release planning with metrics and a comparison");
    await p.getByRole("button", { name: "Send", exact: true }).click();
    if (process.env.TEST_DIAGRAM) {
      const panel = p.locator(".flowView").first();
      await panel.locator("img").waitFor({ timeout: 13000 });
      const action = (name: string) =>
        panel.getByRole("button", { name, exact: true }).click();
      await action("Zoom in");
      await action("Reset zoom");
      await action("Azure");
      await p.screenshot({ path: "/tmp/forma-flow-mobile.png" });
      await action("Expand");
      await p.keyboard.press("Escape");
      await p.setViewportSize({ width: 1300, height: 880 });
      await action("Code");
      await panel
        .locator("textarea")
        .fill("sequenceDiagram\nAlice->>Bob: Hello");
      await action("Preview");
      await panel.locator("img").waitFor();
      await p.waitForFunction(
        () =>
          document.querySelector<HTMLImageElement>(".flowView img")
            ?.naturalWidth,
      );
      const png = p.waitForEvent("download");
      await action("PNG");
      assert((await (await png).suggestedFilename()).endsWith(".png"));
      await action("Presentation");
      const frame = p.frameLocator("iframe[title=Presentation]");
      await frame
        .locator("img[alt=Diagram]")
        .first()
        .waitFor({ state: "attached" });
      await frame
        .locator("img[alt=Diagram]")
        .first()
        .evaluate((e: HTMLImageElement) => e.decode());
      assert(
        await frame
          .locator("img[alt=Diagram]")
          .first()
          .evaluate((e: HTMLImageElement) => e.naturalWidth > 0),
      );
      if (await frame.getByLabel("More tools").isVisible())
        await frame.getByLabel("More tools").click();
      await frame.getByRole("button", { name: "Export", exact: true }).click();
      const ppt = p.waitForEvent("download");
      await frame.getByText("PowerPoint (.pptx)").click();
      const file = await ppt;
      assert((await Bun.file((await file.path())!).bytes()).length > 10000);
      console.log(
        "Diagram mobile, selection, Mermaid editing, PNG, slide conversion OK",
      );
    } else {
      const waiting = p
        .locator(".activityTrigger")
        .filter({ hasText: "Preparing response" });
      await waiting.locator("small").filter({ hasText: "1 s" }).waitFor();
      assert(
        await waiting
          .locator(".activityName")
          .evaluate(
            (el) =>
              el.clientHeight <=
                parseFloat(getComputedStyle(el).lineHeight) + 1 ||
              el.clientHeight < 25,
          ),
      );
      await p.screenshot({ path: "/tmp/waiting-mobile.png" });
      await p.setViewportSize({ width: 1280, height: 720 });
      await p.getByRole("button", { name: /Thinking/ }).click();
      await p
        .locator(".activityBody li[data-running=true]")
        .getByText("Thinking")
        .waitFor();
      await p.waitForTimeout(300);
      await p.screenshot({ path: "/tmp/thinking.png" });
      await p.locator(".streaming .uiMetrics").waitFor();
      await p
        .locator(".activityBody .markdown strong")
        .filter({ hasText: "Release criteria" })
        .first()
        .waitFor();
      assert(offered);
      const check = p.getByRole("checkbox", { name: "Run tests" });
      await check.check();
      await p.locator(".uiProgress small").getByText("1 / 2").waitFor();
      await p.locator(".katex").first().waitFor();
      await p.getByText("Instructions", { exact: true }).click();
      await p.getByText("staging", { exact: true }).waitFor();
      await p.getByRole("searchbox", { name: "Filter rows" }).fill("sao");
      assert.equal(await p.locator(".records [data-index]").count(), 1);
      const downloading = p.waitForEvent("download");
      await p
        .locator(".records")
        .getByRole("button", { name: "Export", exact: true })
        .click();
      await p.getByRole("button", { name: "CSV", exact: true }).click();
      const csv = await Bun.file(await (await downloading).path()).text();
      assert(csv.includes("São Paulo") && !csv.includes("One"));
      await p.getByRole("checkbox", { name: "Only differences" }).check();
      assert.equal(await p.locator(".uiMatrix tbody tr").count(), 1);
      await p.locator(".uiOptions button").last().click();
      assert.equal(await p.locator(".uiMatrix thead th").count(), 3);
      await p.locator(".uiTimeline input").first().check();
      await p.locator(".uiTimeline input:enabled").first().waitFor();
      await p.screenshot({ path: "/tmp/ui-response.png" });
      await p.locator(".uiCard input:enabled").first().waitFor();
      const workspace = await (await p.request.get(base + "workspace")).json();
      const event = workspace.events.find((e: any) => e.status === "ui");
      assert(!JSON.stringify(workspace).includes("PRIVATE_TEST_MARKER"));
      assert(!event.body.includes("<summary>"));
      const stream = await p.evaluate(
        () => (window as any).chatStream as Promise<string>,
      );
      assert(
        stream.includes("reasoning") && !stream.includes("PRIVATE_TEST_MARKER"),
      );
      const log = JSON.parse(event.activity);
      assert(log.steps.some((s: any) => s.phase === "reasoning"));
      assert(log.steps.some((s: any) => s.phase === "interactive"));
      assert(
        log.tools.some(
          (t: any) => t.name === "render_ui" && t.state === "done",
        ),
      );
      const guest = await browser.newPage();
      await guest.goto(base);
      await guest
        .locator("textarea[aria-label=Message]")
        .waitFor({ timeout: 5000 });
      const endpoint = base + "responses/" + event.id + "/check";
      assert.equal(
        (
          await guest.request.post(endpoint, {
            data: { block: 2, item: 0, checked: false },
          })
        ).status(),
        404,
      );
      assert.equal(
        (
          await p.request.post(endpoint, {
            data: { block: 0, item: 0, checked: false },
          })
        ).status(),
        404,
      );
      await guest.close();
      await p.reload();
      assert(await check.isChecked());
      await p
        .getByRole("button", { name: /Reasoning/ })
        .first()
        .click();
      await p
        .locator(".activityBody .markdown strong")
        .filter({ hasText: "Release criteria" })
        .waitFor();
      assert.equal(await p.locator(".activityBody .markdown ol li").count(), 2);
      assert.equal(
        await p.locator(".activityBody .markdown code").textContent(),
        "bun test",
      );
      await p.locator(".activityBody").scrollIntoViewIfNeeded();
      await p.waitForTimeout(320);
      await p.screenshot({ path: "/tmp/answer-complete.png" });
      assert(await p.locator(".uiTimeline input").first().isChecked());
      await p.setViewportSize({ width: 390, height: 770 });
      await p.locator(".activityBody").scrollIntoViewIfNeeded();
      await p.waitForTimeout(300);
      assert(
        await p
          .locator(".activityBody")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      const call = p
        .locator(".stepHistory .traceCall")
        .filter({ hasText: "Interactive response" })
        .first();
      await call.locator("summary").first().click();
      await call.getByText("Technical details", { exact: true }).click();
      await call.getByText("Arguments", { exact: true }).waitFor();
      await call.getByText("Result", { exact: true }).waitFor();
      assert(
        await p
          .locator(".activityBody")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await call.locator("summary").first().click();
      await call.scrollIntoViewIfNeeded();
      await p.waitForTimeout(250);
      await p.screenshot({ path: "/tmp/activity-mobile.png" });
      await p.locator(".uiCompare").scrollIntoViewIfNeeded();
      await p.waitForTimeout(300);
      assert(
        await p
          .locator(".uiCompare")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      assert(
        await p
          .locator(".uiMatrix")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await p.screenshot({ path: "/tmp/ui-mobile.png" });
      await p.getByText("Show code", { exact: true }).click();
      await p
        .locator(".streaming strong")
        .filter({ hasText: "Working" })
        .waitFor();
      assert(previous.includes("[x] Run tests"));
      assert(previous.includes("[x] Week 1"));
      await p.locator(".shiki").first().waitFor();
      await p.locator(".flowView img").first().waitFor();
      assert(
        await p
          .locator(".flowView img")
          .first()
          .evaluate((el: HTMLImageElement) => el.naturalWidth > 0),
      );
      await p.getByText("Preview HTML", { exact: true }).waitFor();
      await p.screenshot({ path: "/tmp/ui-code.png" });
      console.log(
        "Structured streaming, saved state, history, math, HTML, Shiki and Mermaid OK",
      );
    }
  } catch (e) {
    console.error((await p.locator("body").innerText()).slice(-500));
    await p.screenshot({ path: "/tmp/ui-fail.png" });
    throw e;
  }
} finally {
  mock.stop(true);
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
