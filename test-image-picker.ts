import sharp from "sharp";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const weights = (key: string, options: string[]) => ({
  input: { required: { [key]: [options] } },
});
const graphs: any[] = [];
const requests: any[] = [];
const fake = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/object_info")
      return Response.json({
        UNETLoader: weights("unet_name", [
          "krea2_turbo_fp8_scaled.safetensors",
          "qwen_image_2.1_int8_convrot.safetensors",
        ]),
        CLIPLoader: weights("clip_name", [
          "qwen3-vl-4b-heretic_nvfp4.safetensors",
          "qwen3vl_8b_nvfp4_heretic.safetensors",
        ]),
        VAELoader: weights("vae_name", [
          "qwen_image_vae.safetensors",
          "qwen_image_2.1_vae_bf16.safetensors",
        ]),
        TextEncodeQwenImage21: {},
        LoraLoaderModelOnly: weights("lora_name", [
          "AshenCanvasKrea2.safetensors",
          "InkKrea2.safetensors",
          "qwen_image_2.1_portrait.safetensors",
          "qwen2.1_AshenCanvas.safetensors",
          "video.safetensors",
        ]),
        UpscaleModelLoader: weights("model_name", [
          "RealESRGAN_x4plus_anime_6B.pth",
        ]),
        ImageUpscaleWithModel: {},
      });
    if (path === "/upload/image") return Response.json({ name: "ref.png" });
    if (path === "/prompt") {
      graphs.push(((await req.json()) as any).prompt);
      return Response.json({ prompt_id: String(graphs.length) });
    }
    if (path.startsWith("/history/"))
      return Response.json({
        [path.split("/").at(-1)!]: {
          outputs: { "7": { images: [{ filename: "fixture.png" }] } },
        },
      });
    if (path === "/view")
      return new Response(
        await sharp({
          create: {
            width: graphs.length === 1 ? 64 : 128,
            height: graphs.length === 1 ? 64 : 128,
            channels: 3,
            background: "red",
          },
        })
          .png()
          .toBuffer(),
      );
    if (path.endsWith("/chat/completions")) {
      const body = (await req.json()) as any;
      if (
        !body.stream &&
        body.messages[0].content.startsWith("Select an image workflow")
      ) {
        const input = JSON.parse(body.messages.at(-1).content);
        requests.push(input);
        const selection =
          input.operation === "editing"
            ? { model: 0, loras: [0] }
            : { model: 1, loras: [1, 0] };
        return Response.json({
          id: "selection",
          model: "test",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: JSON.stringify(selection),
              },
              finish_reason: "stop",
            },
          ],
        });
      }
      if (!body.stream)
        return Response.json({
          id: "title",
          model: "test",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "Test image" },
              finish_reason: "stop",
            },
          ],
        });
      const delta = {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id: "img1",
            type: "function",
            function: {
              name: "generate_image",
              arguments: JSON.stringify({ prompt: "Illustration" }),
            },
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
                    finish_reason: i ? "tool_calls" : null,
                  },
                ],
              }) +
              "\n\n",
          )
          .join("") + "data: [DONE]\n\n",
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }
    return new Response("", { status: 404 });
  },
});
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      MODELS: "test",
      CHECKPOINT: "",
      LLM_URL: fake.url.href + "v1",
      COMFY_URL: fake.url.origin,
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
  const p = await browser.newPage(),
    g = await browser.newPage();
  for (const page of [p, g]) page.setDefaultTimeout(4000);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    if (await page.locator("[name=name]").count())
      await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.locator('[aria-label="Settings"]').first().waitFor();
  }

  const btn = (name: string) =>
    p.getByRole("button", { name, exact: true }).first();
  await p.goto(base);
  await btn("Create administrator").waitFor();
  await submit(p, "admin@example.org");

  await p.setViewportSize({ width: 393, height: 750 });
  const field = p.locator('textarea[aria-label="Message"]');
  await field.fill("Draft");
  const screen = async (height: number, top: number) => {
    await p.evaluate(
      ([h, y]) => {
        const v = window.visualViewport!;
        Object.defineProperties(v, {
          height: { value: h, configurable: true },
          offsetTop: { value: y, configurable: true },
        });
        v.dispatchEvent(new Event("resize"));
        v.dispatchEvent(new Event("scroll"));
      },
      [height, top],
    );
    await p.waitForTimeout(480);
    for (const el of [field, btn("Send")]) {
      const b = await el.boundingBox();
      assert(
        b && b.y >= top - 1 && b.y + b.height <= height + top + 1,
        JSON.stringify(b),
      );
    }
  };
  await screen(304, 257);
  await p.screenshot({ path: "/tmp/kb.png" });
  await screen(320, 0);
  await screen(750, 0);
  assert.equal(await field.inputValue(), "Draft");
  await field.fill("");
  await p.locator(".createMedia").first().click();
  await btn("Create image").click();
  await btn("Image model and LoRAs").click();
  await p
    .getByText(/Krea 2 Turbo · FP8/)
    .first()
    .click();
  await p.getByRole("checkbox", { name: /AshenCanvas/ }).check();
  await p.screenshot({ path: "/tmp/newmodel.png" });
  await btn("Apply").click();
  assert.match(
    await btn("Image model and LoRAs").innerText(),
    /Krea 2 Turbo.*1 LoRA/,
  );
  if (process.argv.includes("--repeat")) {
    await field.fill("Illustration");
    await btn("Generate image").click();
    await btn("Regenerate with a new seed").waitFor({ timeout: 15000 });
    const { events } = await (await p.request.get(base + "workspace")).json();
    const { image: id, chat } = events.find((e: any) => e.image);
    const settings = await (await p.request.get(base + "image-models")).json();
    const qwen = settings.models.find((m: any) => m.family === "qwen");
    await btn("Regenerate with a new seed").click();
    await p.locator(".repeatPanel select").first().selectOption(qwen.id);
    const replacement = p.locator(".repeatPanel select").nth(1);
    assert.equal(await replacement.inputValue(), "");
    assert.match(await replacement.innerText(), /Similar name/);
    await replacement.selectOption("qwen2.1_AshenCanvas.safetensors");
    await p.locator(".repeatPanel .dark").click();
    for (let i = 0; i < 90 && graphs.length < 2; i++) await Bun.sleep(100);
    assert.equal(graphs[1]["1"].inputs.unet_name, qwen.id);
    assert.equal(graphs[1]["20"].inputs.lora_name, "qwen2.1_AshenCanvas.safetensors");
    assert.equal(graphs[1]["20"].inputs.strength_model, graphs[0]["20"].inputs.strength_model);
    console.log("switch OK");
    const repeat = {
      chat,
      image: id,
      action: "repeat",
      seed: 888,
      variation: true,
    };
    const invalid = await p.request.post(base + "studio/run", {
      data: { ...repeat, model: "missing-model" },
    });
    assert.equal(invalid.status(), 422);
  } else {
    await btn("Exit image mode").click();
    await p.goto(base + "?settings=general");
    await btn("Image model and LoRAs").click();
    await p
      .getByText(/Krea 2 Turbo · FP8/)
      .first()
      .click();
    await p.getByRole("checkbox", { name: /AshenCanvas/ }).check();
    await btn("Save as default").click();
    await p.locator(".modelLibrary[open]").waitFor({ state: "hidden" });
    const settings = await (await p.request.get(base + "image-models")).json();
    assert.match(settings.profile.model, /krea2/);
    assert.equal(settings.profile.loras[0].strength, 0.8);
    assert.equal(
      (
        await p.request.post(base + "image-preferences", {
          data: {
            model: settings.profile.model,
            loras: [{ name: "invalid", strength: 1 }],
          },
        })
      ).status(),
      400,
    );
    await btn("Automatic selection").click();
    const dialog = p.locator(".routeDialog[open]");
    const qwen = settings.models.find((m: any) => m.family === "qwen");
    await dialog.locator("select").selectOption(qwen.id);
    await dialog.locator("summary").first().click();
    await dialog.getByRole("checkbox", { name: /portrait/ }).check();
    await dialog.locator("textarea").first().fill("Portrait retouching");
    for (const [label, context] of [
      ["Qwen", "Photographs"],
      ["Krea", "Painting"],
    ]) {
      const card = dialog.locator(".routeModel").filter({ hasText: label });
      await card.locator("input[type=checkbox]").first().check();
      await card.locator("textarea").first().fill(context);
      if (label === "Krea") {
        await card.locator("summary").click();
        for (const row of await card.locator(".routeAdapter").all()) {
          await row.locator("input[type=checkbox]").check();
          await row.locator("textarea").fill("Inked art");
        }
      }
    }
    await p.screenshot({ path: "/tmp/image-routing.png" });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    const routes = (await (await p.request.get(base + "image-models")).json())
      .routing;
    assert.equal(routes.generation.length, 2);
    assert.equal(routes.editing.model, qwen.id);
    assert.equal(
      (
        await p.request.post(base + "image-routing", {
          data: { ...routes, editing: routes.generation[1] },
        })
      ).status(),
      400,
    );
    await btn("Close settings").click();
    await p.locator(".createMedia").first().click();
    await btn("Create image").click();
    await btn("Batch · 1").click();
    await p.locator(".labDialog[open] input[inputmode=numeric]").fill("777");
    await btn("Done").click();
    await field.fill("Illustration");
    await btn("Generate image").click();
    await btn("Open in canvas").click({ timeout: 10000 });
    assert.equal(
      graphs[0]["21"].inputs.lora_name,
      settings.profile.loras[0].name,
    );
    assert.equal(graphs[0]["5"].inputs.seed, 777);
    assert.equal(graphs[0]["1"].inputs.unet_name, settings.profile.model);
    assert.equal(graphs[0]["20"].inputs.lora_name, "InkKrea2.safetensors");
    assert.deepEqual(graphs[0]["5"].inputs.model, ["21", 0]);
    await btn("Upscale").click();
    await p.getByRole("button", { name: /RealESRGAN.*2×/ }).click();
    await btn("Compare").waitFor({ timeout: 10000 });
    assert.equal(graphs[1]["2"].class_type, "ImageUpscaleWithModel");
    assert.equal(graphs[1]["6"].inputs.width, 128);
    assert.equal(graphs[1]["6"].inputs.height, 128);
    await p.screenshot({ path: "/tmp/scaled-result.png" });
    const { events } = await (await p.request.get(base + "workspace")).json();
    const { image: id, chat } = events.find((event: any) => event.image);
    const edit = await p.request.post(base + "image-edits", {
      data: { image: id, chat, instruction: "Portrait retouching" },
    });
    assert.equal(edit.status(), 200, await edit.text());
    for (let i = 0; i < 60 && graphs.length < 3; i++) await Bun.sleep(100);
    assert.equal(requests.at(-1).request.sourceImage, "Illustration");
    assert.equal(graphs[2]["1"].inputs.unet_name, qwen.id);
    assert.equal(graphs[2]["20"].inputs.lora_name, qwen.loras[0]);
    const batch = await p.request.post(base + "studio/run", {
      data: { chat, image: id, action: "repeat", seed: 777, count: 2 },
    });
    assert.equal(batch.status(), 200, await batch.text());
    for (let i = 0; i < 90 && graphs.length < 5; i++) await Bun.sleep(100);
    assert.deepEqual(
      graphs.slice(3).map((g) => g["5"].inputs.seed),
      [777, 778],
    );
    assert.deepEqual(graphs[0], graphs[3]);
    console.log(
      "Keyboard, image preferences, LoRA queue, upscale and versions OK",
    );
  }
} finally {
  fake.stop();
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
