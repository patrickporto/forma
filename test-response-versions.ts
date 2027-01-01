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
      MODELS: "test,lab/Second,Third,Fourth",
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
  await p.getByText("Create administrator",{exact:true}).waitFor();
  await submit(p, "admin@example.org");
  const field = p.locator("textarea[aria-label=Message]");
  const send = async (msg: string) => {
    await field.fill(msg);
    await p.getByRole("button", { name: "Send", exact: true }).click();
  };

  await p.locator(".model").click();
  await p.getByLabel("Search models").fill("Sec");
  await p.getByRole("button", { name: "lab/Second" }).click();
  await p.setViewportSize({ width: 360, height: 740 });
  await p.locator(".composeField .effortTrigger").click();
  for (const width of [320, 390, 430]) {
    await p.setViewportSize({ width, height: 610 });
    for (const level of ["Auto", "Low", "Medium", "High"]) {
      await p.locator(".effortSteps").getByText(level, { exact: true }).click();
      await p.waitForTimeout(280);
      assert(
        await p.locator(".effortDialog[open]").evaluate((d) => {
          const bars = d.querySelectorAll(".effortMeter > div");
          const dots = d.querySelectorAll(".effortTrack [data-filled]");
          return (
            bars.length === 9 &&
            dots.length === 4 &&
            Array.from(bars).every(
              (b) => b.getBoundingClientRect().width === 3,
            ) &&
            Array.from(dots).every(
              (b) => b.getBoundingClientRect().width === 9,
            ) &&
            d.scrollWidth <= d.clientWidth
          );
        }),
      );
      if (width === 390 && level === "Medium")
        await p.screenshot({ path: "/tmp/effort-modal.png" });
    }
  }
  await p.getByRole("slider").press("End");
  await p.getByRole("button", { name: "Done", exact: true }).click();
  await p.reload();
  await p.locator(".effortTrigger[data-level=high]").waitFor();
  await p.locator(".model").getByText("Second").waitFor();
  console.log("Model search and persisted effort OK");
  await send("Explain foobar");
  const again = p.getByRole("button", { name: "Generate another response" });
  await again.last().click();
  await p.getByText("Delivered 2", { exact: true }).waitFor();
  assert.equal(await p.locator(".user").count(), 1);
  assert.equal(await p.locator(".assistant").count(), 1);
  assert.doesNotMatch(lastPrompt, /previous question again/);
  const offset=await p.locator(".assistant").evaluate(el=>{
    const logo=el.querySelector(":scope > svg")!.getBoundingClientRect()
    const line=el.querySelector(".markdown p")!.getBoundingClientRect()
    return logo.top+logo.height/2-line.top-line.height/2
  })
  console.log("Logo offset",offset)
  assert(Math.abs(offset)<1)
  await p.locator(".activityShortcut").click();
  await p.locator(".activityDetails .activityBody").waitFor();
  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 790 });
    await p.waitForTimeout(300);
    assert(
      await p
        .locator(".responseControls")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    if (width === 390)
      await p.screenshot({ path: "/tmp/forma-activity-review.png" });
  }
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.locator(".activityShortcut").click();
  await p.locator(".activityDetails").waitFor({ state: "detached" });
  await p.getByLabel("Previous response").click();
  await p.getByText("Delivered 1", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("Delivered 1", { exact: true }).waitFor();
  await again.last().click();
  await p.getByText("Delivered 3", { exact: true }).waitFor();
  await p.getByText("3 / 3", { exact: true }).waitFor();
  assert.equal(await p.locator(".user").count(), 1);
  await p.getByLabel("Previous response").click();
  await p.getByText("Delivered 2", { exact: true }).waitFor();
  await send("Continue this analysis");
  await p.getByText("Delivered 4", { exact: true }).waitFor();
  assert.match(lastPrompt, /Delivered 2/);
  assert.doesNotMatch(lastPrompt, /Delivered [13]/);
  await field.fill("Independent draft");
  const original=p.locator(".user").last();
  const edit=original.getByRole("button",{name:"Edit message"});
  const inline=p.locator(".messageEdit textarea");
  for(const width of [360,1280]){
    await p.setViewportSize({width,height:800});
    await original.hover();
    await edit.click();
    assert.equal(await inline.inputValue(),"Continue this analysis");
    assert(await p.locator(".messageEdit [type=submit]").isDisabled());
    await inline.fill("Changed");
    await inline.press("Escape");
    assert.equal(await field.inputValue(),"Independent draft");
  }
  await original.hover();
  await edit.click();
  await inline.fill("Edited analysis");
  await inline.press("Shift+Enter");
  await inline.pressSequentially("Second line");
  await inline.press("Enter");
  await p.getByText("Delivered 5",{exact:true}).waitFor();
  assert.equal(await field.inputValue(),"Independent draft");
  assert.equal(await p.locator(".user").count(),3);
  assert.match(lastPrompt,/Edited analysis/);
  await p.getByText("Delivered 4",{exact:true}).waitFor();
  console.log("Regeneration, switching versions, context and reload OK");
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
