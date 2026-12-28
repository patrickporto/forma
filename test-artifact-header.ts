import sharp from "sharp";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/forma-test-");
for (const file of ["public", "index.html", "workflows"])
  symlinkSync(process.cwd() + "/" + file, dir + "/" + file);
const start = () =>
  Bun.spawn([process.execPath, process.cwd() + "/src/server.ts"], {
    cwd: dir,
    env: { ...process.env, PORT: "0", MODELS: "test" },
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
  const post = async (path: string, data: object) => {
    const res = await p.request.post(base + path, { data });
    if (!res.ok())
      throw Error(
        path + " " + res.status() + " " + (await res.text()).slice(0, 100),
      );
    return res.json();
  };
  const chat = Bun.randomUUIDv7();
  await post("chats", { id: chat, temporary: false });
  const save = (n: number, doc?: string) =>
    post("docs", {
      chat,
      title: "Meu site",
      doc,
      base: n - 1,
      blocks: [
        {
          type: "codeBlock",
          props: { language: "html" },
          content: [
            {
              type: "text",
              text:
                '<button onclick="this.textContent=123">Teste ' +
                n +
                '</button><script>try{localStorage.getItem("test");document.body.append("unsafe")}catch{}</script>',
              styles: {},
            },
          ],
        },
      ],
    });
  const { doc } = await save(1);
  const title = "A Sombra do Demon Lord — Aventura: O Coração de Cinzas";
  const paper = await post("docs", {
    chat,
    title,
    base: 0,
    blocks: [
      {
        type: "heading",
        props: { level: 1 },
        content: "A Sombra do Demon Lord",
      },
      {
        type: "heading",
        props: { level: 2 },
        content: "Aventura: O Coração de Cinzas",
      },
      {
        type: "paragraph",
        content:
          "Uma aventura de 2 a 4 sessões para personagens de nível 1 a 3.",
      },
    ],
  });
  async function upload(name: string, mimeType: string, buffer: Buffer) {
    const response = await p.request.post(base + "drive/upload", {
      multipart: { chat, file: { name, mimeType, buffer } },
    });
    assert(response.ok(), await response.text());
    return (await response.json()).id;
  }
  const long = await post("docs", {
    chat,
    title,
    base: 0,
    blocks: Array.from({ length: 60 }, (_, i) => ({
      type: "paragraph",
      content: "Paragraph number " + i + " in a long adventure.",
    })),
  });
  const image = await upload(
    "image.png",
    "image/png",
    await sharp({
      create: { width: 500, height: 350, channels: 3, background: "#d4d6dc" },
    })
      .png()
      .toBuffer(),
  );
  const file = await upload(
    title + ".txt",
    "text/plain",
    Buffer.from("Long document content ".repeat(32000)),
  );
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 700 });
    for (const [kind, id, selector] of [
      ["doc", paper.doc, ".plainTitle textarea"],
      ["web", doc, ".pageTitle textarea"],
      ["image", image, ".imageStudio header"],
      ["file", file, ".sharedFile"],
    ]) {
      await p.goto(
        base +
          "artifact/" +
          id +
          (kind === "doc" || kind === "web" ? "?v=1" : ""),
      );
      await p.locator(selector).waitFor();
      if (kind === "doc") {
        await p.locator(".revisionBar .picker").waitFor();
        assert.doesNotMatch(
          await p.locator(".artifacts").innerText(),
          /blocknote/i,
        );
      }
      await p.waitForTimeout(450);
      if (process.env.HEADER_SCREENSHOTS)
        await p.screenshot({
          path: process.env.HEADER_SCREENSHOTS + "/" + kind + width + ".png",
        });
      const overflow = await p.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            ".artifactHead,.revisionBar,.webTools,.studioBar,.paper,.artifactCaption textarea,.imageStudio header,.shareDialog",
          ),
        )
          .filter(
            (el) =>
              el.scrollWidth > el.clientWidth + 1 ||
              (el.matches("textarea") && el.scrollHeight > el.clientHeight + 1),
          )
          .map((el) => [
            el.outerHTML.slice(0, 50),
            el.clientWidth,
            el.scrollWidth,
            el.clientHeight,
            el.scrollHeight,
            getComputedStyle(el).maxHeight,
          ]),
      );
      assert.deepEqual(
        overflow,
        [],
        kind + " " + width + ": " + JSON.stringify(overflow),
      );
      if (kind === "doc" || kind === "web") {
        await p.locator(".revisionBar .picker").click();
        await p.locator("dialog[open] [aria-pressed=true]").waitFor();
        await p.keyboard.press("Escape");
      }
      if (kind === "doc") {
        await p.goto(base + "artifact/" + long.doc + "?v=1");
        const end = p.locator(".bn-editor p").last();
        await end.click();
        await p.keyboard.press("End");
        await p.waitForTimeout(250);
        await p.evaluate(() => {
          const viewport = window.visualViewport!;
          Object.defineProperties(viewport, {
            height: { value: 285, configurable: true },
            offsetTop: { value: 190, configurable: true },
          });
          viewport.dispatchEvent(new Event("resize"));
          viewport.dispatchEvent(new Event("scroll"));
        });
        await p.waitForSelector("html.keyboard-open");
        await p.waitForTimeout(450);
        const caret = await p.evaluate(() => {
          const range = document
            .getSelection()!
            .getRangeAt(0)
            .getBoundingClientRect();
          const box = document.querySelector(".paper")!.getBoundingClientRect();
          return {
            top: range.top,
            bottom: range.bottom,
            min: box.top,
            max: box.bottom,
          };
        });
        assert(
          caret.top >= caret.min - 1 && caret.bottom <= caret.max + 1,
          JSON.stringify(caret),
        );
        const bounds = await p.locator(".artifacts").boundingBox();
        assert(
          bounds &&
            Math.abs(bounds.y - 190) < 1 &&
            Math.abs(bounds.height - 285) < 1,
          JSON.stringify(bounds),
        );
        assert(
          await p
            .locator(".paper")
            .evaluate(
              (el) =>
                el.clientHeight > 80 &&
                el.closest(".document")!.scrollTop === 0,
            ),
        );
        if (process.env.HEADER_SCREENSHOTS)
          await p.screenshot({
            path: process.env.HEADER_SCREENSHOTS + "/focus" + width + ".png",
          });
      }
      console.log(kind, width, "OK");
    }
  }
} finally {
  server.kill();
  await server.exited;
  await browser.close();
  rmSync(dir, { recursive: true });
}
