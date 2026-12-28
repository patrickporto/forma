import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
if (process.env.TEST_LOCAL_SEARCH)
  symlinkSync(process.cwd() + "/.venv-search", dir + "/.venv-search");
let compactions = 0,
  lastPrompt = "";
let count = 0,
  empty = false,
  fail = false,
  delay = 0;
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    const b = (await req.json()) as any;
    if (
      !b.stream &&
      b.messages[0].content.startsWith("Summarize the supplied conversation")
    ) {
      compactions++;
      if (compactions === 2) return new Response("Busy", { status: 503 });
      return Response.json({
        model: "test",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "Summary marker" },
            finish_reason: "stop",
          },
        ],
      });
    }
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
    lastPrompt = JSON.stringify(b.messages);
    count++;
    if (fail)
      return Response.json(
        { error: { message: "Unavailable" } },
        { status: 400 },
      );
    if (JSON.stringify(b.messages.at(-1)).includes("Slow test")) {
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                "data: " +
                  JSON.stringify({
                    id: "a",
                    model: "test",
                    choices: [
                      {
                        index: 0,
                        delta: { role: "assistant", content: "Partial marker" },
                        finish_reason: null,
                      },
                    ],
                  }) +
                  "\n\n",
              ),
            );
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }
    if (delay) await Bun.sleep(delay);
    const data = [
      {
        role: "assistant",
        content: empty
          ? ""
          : "Delivered " + count + (count === 1 ? "\n\n[1]" : ""),
      },
      {},
    ]
      .map(
        (delta, i) =>
          "data: " +
          JSON.stringify({
            id: "a",
            model: "test",
            choices: [{ index: 0, delta, finish_reason: i ? "stop" : null }],
          }) +
          "\n\n",
      )
      .join("");
    return new Response(data + "data: [DONE]\n\n", {
      headers: { "Content-Type": "text/event-stream" },
    });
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
    await page.locator('[aria-label="Settings"]').first().waitFor();
  }
  await p.goto(base);
  await submit(p, "admin@example.org");
  const field = p.locator("textarea[aria-label=Message]");
  const send = async (msg: string) => {
    await field.fill(msg);
    await p.getByRole("button", { name: "Send", exact: true }).click();
  };
  let attempts = 0;
  const ids: string[] = [];
  await p.route("**/chat", async (route) => {
    ids.push(route.request().postDataJSON().messageId);
    attempts++;
    if (attempts <= 3) return route.abort("failed");
    if (attempts === 5) {
      await route.fetch();
      return route.abort("failed");
    }
    return route.continue();
  });
  const resend = p.getByRole("button", { name: "Resend", exact: true });
  await p
    .locator('input[type=file][accept*="pdf"]')
    .first()
    .setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Release notes"),
    });
  await send("First message");
  await resend.waitFor({ timeout: 10000 });
  assert.equal(attempts, 3);
  assert.equal(new Set(ids).size, 1);
  await p.getByText("Not sent", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("notes.txt", { exact: true }).waitFor();
  await resend.click();
  await p.getByText("Delivered 1", { exact: true }).waitFor();
  await p.locator(".citationIndex").first().click();
  await p
    .locator(".evidenceDialog blockquote")
    .filter({ hasText: "Release notes" })
    .waitFor();
  assert.equal(
    await p.locator(".evidenceDialog a").getAttribute("download"),
    "notes.txt",
  );
  await p.locator(".evidenceDialog header button").click();
  await p.locator(".evidenceDialog").waitFor({ state: "detached" });
  assert.equal(ids[0], ids[3]);
  await send("Second message");
  await p.getByText("Delivered 2", { exact: true }).waitFor();
  assert.equal(await p.locator(".continueRun").count(), 0);
  assert.equal(await p.locator(".citationIndex").count(), 1);
  assert.equal(ids[4], ids[5]);
  const workspace = async () =>
    await (await p.request.get(base + "workspace")).json();
  assert.equal((await workspace()).events.length, 4);
  const tools = p.locator(".answerTools").last();
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    document.execCommand = (command) => {
      document.body.dataset.copied = (
        document.activeElement as HTMLTextAreaElement
      ).value;
      return command === "copy";
    };
  });
  await tools.getByLabel("Copy response").click();
  await tools.getByLabel("Copied").waitFor();
  assert.equal(
    await p.locator("body").getAttribute("data-copied"),
    "Delivered 2",
  );
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw Error("Denied");
        },
      },
    });
    document.execCommand = () => false;
  });
  await tools.getByLabel("Copy link").click();
  const manual = p.locator("dialog textarea");
  await manual.waitFor();
  assert.match(await manual.inputValue(), /#message-/);
  await p.keyboard.press("Escape");
  await manual.waitFor({ state: "detached" });
  await tools.getByRole("button", { name: "Helpful", exact: true }).click();
  await tools.locator('[aria-label="Helpful"][aria-pressed=true]').waitFor();
  assert.equal((await workspace()).events.at(-1).rating, 1);
  const negative = tools.getByRole("button", {
    name: "Not helpful",
    exact: true,
  });
  await negative.click();
  await tools.getByRole("button", { name: "Too long", exact: true }).click();
  await tools.locator("[aria-expanded=false]").waitFor();
  assert.equal((await workspace()).events.at(-1).ratingReason, "long");
  await p.reload();
  await tools
    .locator('[aria-label="Not helpful"][aria-pressed=true]')
    .waitFor();
  await tools.getByRole("button", { name: "Too long", exact: true }).waitFor();
  await negative.click();
  await tools
    .locator('[aria-label="Not helpful"][aria-pressed=false]')
    .waitFor();
  assert.equal((await workspace()).events.at(-1).ratingReason, null);
  assert.equal(count, 2);
  assert.equal((await workspace()).files.length, 1);
  fail = true;
  await send("Third message");
  const retry = p.getByRole("button", { name: "Retry response", exact: true });
  await retry.waitFor();
  assert.doesNotMatch(
    await p.locator(".responseFailure").innerText(),
    /Chat failed|Error:|Unavailable/,
  );
  assert.equal((await workspace()).events.at(-1).body, "");
  await retry.click();
  await p.waitForFunction(
    () => document.querySelectorAll(".deliveryIssue").length === 1,
  );
  await retry.waitFor();
  assert.equal(count, 4);
  fail = false;
  await retry.click();
  await p.getByText("Delivered 5", { exact: true }).waitFor();
  assert.equal(
    (await workspace()).events.filter((e: any) => e.role === "user").length,
    3,
  );
  delay = 3400;
  await send("Fourth message");
  await p.getByText("Preparing response", { exact: true }).waitFor();
  await p.reload();
  await p
    .locator(".assistant.liveReply .activityTrigger")
    .getByText("Preparing response")
    .waitFor();
  assert.equal(
    await p.locator(".user").getByText("Preparing response").count(),
    0,
  );
  assert.equal(await p.locator(".liveReply").count(), 1);
  await p.getByText("Delivered 6", { exact: true }).waitFor({ timeout: 9000 });
  await p.setViewportSize({ width: 360, height: 680 });
  delay = 0;
  empty = true;
  await send("Empty response");
  await retry.waitFor();
  const card = p.locator(".responseFailure");
  assert.match(await card.innerText(), /empty response/);
  assert(await card.evaluate((el) => el.scrollWidth <= el.clientWidth));
  if (process.env.FAILURE_SCREENSHOT)
    await p.screenshot({ path: process.env.FAILURE_SCREENSHOT });
  empty = false;
  delay = 1000;
  await retry.click();
  await p.getByText("Preparing response", { exact: true }).waitFor();
  assert.equal(await card.count(), 0);
  await p.getByText("Delivered 8", { exact: true }).waitFor();
  assert.equal(await card.count(), 0);
  assert.equal(
    (await workspace()).events.filter((e: any) => e.body === "Empty response")
      .length,
    1,
  );
  delay = 0;
  const chat = Bun.randomUUIDv7();
  assert(
    (
      await p.request.post(base + "chats", {
        data: { id: chat, temporary: false },
      })
    ).ok(),
  );
  for (let i = 0; i < 18; i++) {
    const response = await p.request.post(base + "chat", {
      data: {
        chat,
        text: i === 4 ? "Meu carro quebrou na estrada" : "Turn " + i,
        model: "test",
      },
    });
    const packets = await response.text();
    assert.match(packets, /Delivered/);
    if (i === 16) assert.match(packets, /Compacting conversation/);
  }
  assert.equal(compactions, 1);
  assert.match(lastPrompt, /Summary marker/);
  assert.match(lastPrompt, /Turn 16/);
  assert.match(lastPrompt, /Turn 17/);
  assert.doesNotMatch(lastPrompt, /Turn 0"/);
  for (let i = 18; i <= 27; i++) {
    const response = await p.request.post(base + "chat", {
      data: { chat, text: "Turn " + i, model: "test" },
    });
    assert.match(await response.text(), /Delivered/);
  }
  assert.equal(compactions, 2);
  assert.match(lastPrompt, /Summary marker/);
  assert.match(lastPrompt, /Turn 10/);
  assert.match(lastPrompt, /Turn 27/);
  await p.goto(base + "chat/" + chat);
  await p.locator(".contextMeter").waitFor();
  for (const width of [320, 375, 390, 430]) {
    await p.setViewportSize({ width, height: 844 });
    assert(
      await p
        .locator(".composeField")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await field.fill("Draft example");
  await p.locator(".contextMeter").click();
  await p.getByText("Included summary", { exact: true }).waitFor();
  await p.getByText("Draft tokens", { exact: true }).waitFor();
  await p
    .locator(".contextDialog")
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await p.screenshot({ path: "/tmp/usage-view.png" });
  await p.getByRole("button", { name: "Compact now" }).click();
  await p
    .locator(".contextRows")
    .getByText("Summary marker", { exact: true })
    .waitFor();
  assert.equal(compactions, 3);
  assert.equal(await p.locator(".contextRows button").count(), 3);
  assert.equal(await field.inputValue(), "Draft example");
  await p
    .locator(".contextHistory summary")
    .filter({ hasText: "Compactions · 3" })
    .waitFor();
  await p.screenshot({ path: "/tmp/usage-after.png", animations: "disabled" });
  await p.locator(".contextDialog header button").click();
  await p.locator(".contextDialog").waitFor({ state: "hidden" });
  await p.screenshot({ path: "/tmp/usage-composer.png" });
  await field.fill("");
  await p.keyboard.press("Control+k");
  const search = p.locator(".findField input");
  await search.fill(
    process.env.TEST_LOCAL_SEARCH ? "problemas com o automóvel" : "carro",
  );
  await p
    .locator(".findDialog em")
    .filter({ hasText: "Meu carro quebrou na estrada" })
    .click({ timeout: 15000 });
  const match = p.locator('[data-cited="true"]');
  await match.waitFor();
  assert.match(await match.innerText(), /Meu carro quebrou/);
  await p.waitForTimeout(450);
  assert(
    await match.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom > 0 &&
        el.getBoundingClientRect().top < innerHeight,
    ),
  );
  const action = (name: string) =>
    p.getByRole("button", { name, exact: true }).last();
  await send("Slow test one");
  await p.getByText("Partial marker", { exact: true }).last().waitFor();
  await field.fill("Later task");
  await action("Queue").click();
  await field.fill(
    "Summarize the results and highlight the three most important findings for the team.",
  );
  await action("Queue").click();
  await p.setViewportSize({ width: 390, height: 844 });
  const queue = p.locator(".commandQueue");
  await queue.locator("li").nth(1).waitFor();
  await field.fill("Prepare a short presentation");
  assert(await queue.evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert(
    await p
      .locator(".runActions")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await queue.locator(".queueText").last().click();
  await queue.locator(".queueText[aria-expanded=true]").waitFor();
  await action("Send next").click();
  await queue
    .locator("li")
    .first()
    .getByText(/Summarize the results/)
    .waitFor();
  await queue.locator(".queueSummary").click();
  await queue.locator("ol").waitFor({ state: "hidden" });
  await queue.locator(".queueSummary").click();
  await queue
    .locator("li")
    .first()
    .getByRole("button", { name: "Remove" })
    .click();
  await field.fill("");
  await p.setViewportSize({ width: 1280, height: 800 });
  await queue.locator("li").nth(1).waitFor({ state: "detached" });
  await action("Stop generation").click();
  await action("Resume queue").waitFor();
  const continued = count + 1;
  await action("Continue").click();
  await p
    .getByText("Delivered " + continued, { exact: true })
    .last()
    .waitFor({ timeout: 5000 });
  assert.match(lastPrompt, /Partial marker/);
  assert.match(lastPrompt, /Continue from where/);
  await action("Resume queue").click();
  await p.waitForFunction(() => !document.querySelector(".commandQueue"));
  await action("Send").waitFor();
  assert.match(lastPrompt, /Later task/);
  await send("Slow test two");
  await p
    .locator(".liveReply")
    .getByText("Partial marker", { exact: true })
    .waitFor();
  await field.fill("New direction");
  await action("Steer").click();
  await p.waitForFunction(() => !document.querySelector(".commandQueue"));
  await p
    .locator(".user")
    .getByText("New direction", { exact: true })
    .last()
    .waitFor();
  await action("Send").waitFor();
  assert.match(lastPrompt, /New direction/);
  console.log("Stop, continue, queue and steer OK");
  console.log("Incremental context, reuse and fallback OK");
  console.log(
    "Network retries, manual resend, duplicate prevention, model retry and reconnection OK",
  );
} catch (e) {
  console.error(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      -420,
    ),
  );
  throw e;
} finally {
  mock.stop(true);
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
