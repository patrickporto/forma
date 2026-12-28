import sharp from "sharp";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const mock = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: () =>
    Response.json({
      id: "a",
      model: "test",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "Texto reescrito." },
          finish_reason: "stop",
        },
      ],
    }),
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
  const chat = Bun.randomUUIDv7();
  assert(
    (
      await p.request.post(base + "chats", {
        data: { id: chat, temporary: false },
      })
    ).ok(),
  );
  const buffer = await sharp(
    Buffer.from(
      '<svg width="512" height="512"><rect width="512" height="512" fill="white"/><circle cx="256" cy="256" r="130" fill="red"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const res = await p.request.post(base + "drive/upload", {
    multipart: {
      chat,
      file: { name: "circle.png", mimeType: "image/png", buffer },
    },
  });
  assert(res.ok(), await res.text());
  const image = (await res.json()).id;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + "artifact/" + image);
  const tools = p.getByRole("button", { name: "Image tools", exact: true });
  await tools.click();
  const lab = p.locator(".labDialog[open]");
  await lab.getByText("Expand", { exact: true }).click();
  const edge = await lab.locator(".labEdge.right").boundingBox();
  assert(edge);
  await p.mouse.move(edge.x + 22, edge.y + 18);
  await p.mouse.down();
  await p.mouse.move(edge.x + 53, edge.y + 18, { steps: 4 });
  await p.mouse.up();
  assert(!(await lab.locator(".dark").isDisabled()));
  await lab.getByText("Select", { exact: true }).click();
  await lab.getByRole("button", { name: "Select subject" }).waitFor();
  await p.waitForFunction(() =>
    Array.from(
      document.querySelectorAll(".labDialog fieldset button:enabled"),
    ).some((e) => e.textContent === "Select subject"),
  );

  await lab.locator(".labPick").click();
  await lab.waitFor({ state: "hidden", timeout: 90000 });
  assert(await p.getByRole("button", { name: "Clear selection" }).isEnabled());
  await tools.click();
  await lab.getByText("Remove background", { exact: true }).click();
  await p.locator(".imageStudio .comparator").waitFor({ state: "hidden" });
  await p
    .getByRole("button", { name: "Compare", exact: true })
    .click({ timeout: 90000 });
  await p.locator(".comparator").waitFor();
  const workspace = await (await p.request.get(base + "workspace")).json();
  const output = workspace.events.find((e: any) => e.parent === image);
  assert(output.image);
  const alpha = await sharp(
    await (await p.request.get(base + "image/" + output.image)).body(),
  )
    .extractChannel("alpha")
    .raw()
    .toBuffer();
  assert(alpha[0] < 10 && alpha[256 * 512 + 256] > 240);
  console.log("Mobile expansion drag, real SAM, cutout and comparison OK");
  await p.goto(base + "artifact/" + image);
  await tools.click();
  await lab.getByText("Layers", { exact: true }).click();
  await lab
    .locator("textarea")
    .fill("Remove the red circle and leave a clean white background.");
  await lab.getByRole("button", { name: "Separate layers" }).click();
  await lab.locator(".labStack").waitFor({ timeout: 300000 });
  await lab.locator("input[type=range]").first().fill("0.5");
  await lab.getByRole("button", { name: "Save version" }).click();
  await lab.waitFor({ state: "hidden" });
  async function finished(predicate: (events: any[]) => boolean) {
    for (let i = 0; i < 60; i++) {
      const data = await (await p.request.get(base + "workspace")).json();
      const failed = data.events.find((e: any) => e.status === "failed");
      if (failed) throw Error(failed.body);
      if (predicate(data.events)) return data;
      await Bun.sleep(250);
    }
    throw Error("Jobs not completed");
  }
  const results = await finished((rows) =>
    rows.some((e) => e.recipe && JSON.parse(e.recipe).composite),
  );
  const composite = results.events.find(
    (e: any) => e.recipe && JSON.parse(e.recipe).composite,
  );
  const rgb = await sharp(
    await (await p.request.get(base + "image/" + composite.image)).body(),
  )
    .removeAlpha()
    .raw()
    .toBuffer();
  const green = rgb[(256 * 512 + 256) * 3 + 1];
  assert(green > 90 && green < 155, "opacity: " + green);
  console.log("Ideogram clean plate, layer controls and compositing OK");
  const repeat = await p.request.post(base + "studio/run", {
    data: { chat, image: output.image, action: "repeat", count: 2, seed: 123 },
  });
  const ids = (await repeat.json()).ids;
  assert.equal(ids.length, 2);
  const { events } = (await finished(
    (rows) =>
      rows.filter((e) => ids.includes(e.id) && e.status === "done").length ===
      2,
  )) as { events: any[] };
  assert.deepEqual(
    events
      .filter((e: any) => ids.includes(e.id))
      .map((e: any) => JSON.parse(e.recipe).seed),
    [123, 124],
  );
  console.log("Batch queue and seed sequence OK");
} catch (e) {
  console.log(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      -440,
    ),
  );
  throw e;
} finally {
  server.kill();
  mock.stop(true);
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
