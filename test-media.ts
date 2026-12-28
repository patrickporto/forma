import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
if (process.env.TEST_LOCAL_SEARCH)
  symlinkSync(process.cwd() + "/.venv-search", dir + "/.venv-search");
const mp4 = Bun.spawnSync([
  "ffmpeg",
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "color=blue:s=128x128:d=2",
  "-an",
  "-c:v",
  "libx264",
  "-movflags",
  "frag_keyframe+empty_moov",
  "-f",
  "mp4",
  "pipe:1",
]).stdout;
const mp3 = Bun.spawnSync([
  "ffmpeg",
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "anullsrc=r=48000",
  "-t",
  "1",
  "-f",
  "mp3",
  "pipe:1",
]).stdout;
let graph: any;
const mock = Bun.serve({
  port: 0,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/prompt") {
      graph = ((await req.json()) as any).prompt;
      return Response.json({ prompt_id: "remote" });
    }
    if (url.pathname === "/upload/image")
      return Response.json({
        name: ((await req.formData()).get("image") as File).name,
      });
    if (url.pathname === "/history/remote")
      return Response.json({
        remote: {
          outputs: {
            "14":
              graph["14"].class_type === "SaveAudioMP3"
                ? { audio: [{ filename: "out.mp3" }] }
                : { images: [{ filename: "out.mp4" }] },
          },
        },
      });
    if (url.pathname === "/view")
      return new Response(
        url.searchParams.get("filename") === "out.mp3" ? mp3 : mp4,
      );
    return new Response(null, { status: 404 });
  },
});
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      MODELS: "test",
      COMFY_URL: mock.url.origin,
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
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(6000);
  const password = crypto.randomUUID();
  async function submit(page: typeof p, email: string) {
    if (await page.locator("[name=name]").count()) await page.fill("[name=name]", "Test User");
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
    if (await page.locator("[name=confirm]").count())
      await page.fill("[name=confirm]", password);
    await page.click("form .dark");
    await page.getByLabel("Media studio").first().waitFor();
  }
  await p.goto(base);
  await submit(p, "admin@example.org");

  await p.getByLabel("Media studio").first().click();
  const dialog = p.locator("dialog.mediaStudio");
  await dialog.getByText("Music", { exact: true }).click();
  await dialog
    .getByLabel("Musical direction")
    .fill("Original ambient, soft marimba");
  await dialog.getByText("Generate music", { exact: true }).click();
  const player = dialog.locator("audio");
  await player.waitFor({ timeout: 20000 });
  assert.equal(graph["3"].class_type, "TextEncodeAceMusicFlash");
  assert.deepEqual(graph["5"].inputs.seconds, ["3", 1]);
  const track = new URL((await player.getAttribute("src"))!, base).href;
  assert.equal((await (await p.request.get(track)).body()).length, mp3.length);
  const other = await browser.newPage();
  assert.notEqual((await other.request.get(track)).status(), 200);
  await other.close();
  await dialog.getByText("Reuse settings").click();
  assert.ok(await dialog.getByLabel("Seed").inputValue());
  console.log("Mobile ACE Music, playback, access and seed reuse OK");
  await dialog.getByText("Style", { exact: true }).click();
  const sharp = (await import("sharp")).default;
  await dialog.locator("input[type=file]").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 10, height: 10, channels: 3, background: "red" },
    })
      .png()
      .toBuffer(),
  });
  await dialog.getByText("#FF0000").waitFor();
  await dialog.getByText("Use in video").click();
  await dialog.getByText("Render", { exact: true }).click();
  await dialog.locator("video").waitFor({ timeout: 16000 });
  assert.ok(graph["6"].inputs["ref_images.ref_image_0"]);
  const videoPath = await dialog.locator("video").getAttribute("src");
  const clip = await p.request.get(base + videoPath!.slice(1));
  assert.equal((await clip.body()).length, mp4.length);
  const stranger = await browser.newPage();
  assert.notEqual(
    (await stranger.request.get(base + videoPath!.slice(1))).status(),
    200,
  );
  await stranger.close();
  await dialog.getByText("Edit video").click();
  await dialog.locator("textarea").fill("Shift the color");
  await dialog.getByText("Render", { exact: true }).click();
  await dialog.locator("video").nth(1).waitFor({ timeout: 20000 });
  assert.ok(graph["6"].inputs["ref_videos.ref_video_0"]);
  await dialog.getByText("Prompts", { exact: true }).click();
  await dialog.locator("article").first().getByLabel("Favorites").click();
  await dialog.locator("article button[aria-pressed=true]").waitFor();
  assert.equal(
    await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth),
    true,
  );
  await dialog.getByText("Timeline", { exact: true }).click();
  const list = dialog.locator(".cutBoard select").first();
  await list.selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "Split", exact: true }).click();
  assert.equal(await dialog.locator("article").count(), 2);
  await dialog.getByRole("button", { name: "Undo", exact: true }).click();
  assert.equal(await dialog.locator("article").count(), 1);
  await dialog.getByRole("button", { name: "Redo", exact: true }).click();
  await dialog.getByRole("button", { name: "Export", exact: true }).click();
  await dialog.locator("video").nth(2).waitFor({ timeout: 18000 });
  const rendered = (await (await p.request.get(base + "media")).json())
    .videos[0];
  assert.equal(rendered.status, "done");
  assert.ok(rendered.parent);
  console.log("Timeline split, undo, redo, FFmpeg and version link OK");
  console.log(
    "Mobile palette, H3 submission, edit, playback element, prompt favorite OK",
  );
} finally {
  await browser.close();
  server.kill();
  await server.exited;
  mock.stop(true);
  rmSync(dir, { recursive: true, force: true });
}
