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
      SITE_DOMAINS: "demo.forma.test",
      VISION: "true",
      MODELS: "test",
      LLM_URL: process.env.TEST_VISION_MODEL
        ? "http://127.0.0.1:11434/v1"
        : mock.url.href,
      SITE_VISION_MODEL: process.env.TEST_VISION_MODEL || "",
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
  const { readProject, reactStarter, encodeProject } =
    await import("./src/web-project");
  const project = readProject(reactStarter)!;
  const post = async (path: string, data: any) => {
    const r = await p.request.post(base + path, { data, timeout: 150000 });
    assert(r.ok(), (await r.text()).slice(0, 160));
    return r.json();
  };
  const save = (version: number, doc?: string) =>
    post("docs", {
      title: "Sample",
      chat,
      doc,
      base: version - 1,
      blocks: [
        {
          type: "codeBlock",
          props: { language: "html" },
          content: encodeProject(project),
        },
      ],
    });
  const { doc } = await save(1);
  p.on("pageerror", (e) => console.error(String(e).slice(0, 240)));
  await p.goto(base + "artifact/" + doc);
  const frame = p.frameLocator(".projectStudio iframe");
  await frame.getByText("Hello, React.").waitFor();
  await frame.getByText("Clicks: 0").click();
  await frame.getByText("Clicks: 1").waitFor();
  assert.equal(
    (await frame
      .locator("button")
      .evaluate((b) => getComputedStyle(b).borderRadius)) !== "0px",
    true,
  );
  assert.equal(
    await frame.locator("button").evaluate(() => {
      try {
        return !!parent.document;
      } catch {
        return false;
      }
    }),
    false,
  );
  const studio = p.locator(".projectStudio");
  const button = (name: string) =>
    studio.getByRole("button", { name, exact: true });
  await button("Split").click();
  await p.setViewportSize({ width: 390, height: 844 });
  await button("Packages").click();
  await studio.locator("input[type=checkbox]").first().check();
  await button("Packages").click();
  await studio.locator(".cm-content").click();
  await p.keyboard.press("Control+a");
  await p.keyboard.insertText(
    'import {Check} from "lucide-react"; console.log("Live");export default function App(){return <button><Check/>Edited</button>}',
  );
  await frame.getByText("Edited").waitFor({ timeout: 12000 });
  await button("Console 1").click();
  await studio.getByText("log · Live").waitFor();
  await p.screenshot({ path: "/tmp/forma-project.png" });
  const test = await post("web/check", {
    project,
    model: "test",
    inspect: false,
  });
  assert(test.results[0].ok);
  const vision = await post("web/check", {
    project,
    model: "test",
    inspect: true,
  });
  if (process.env.TEST_VISION_MODEL) {
    assert(vision.report.length > 20);
    console.log(vision.model, vision.report.slice(0, 110));
  } else assert.equal(vision.report, "Texto reescrito.");
  const first = await post("sharing/" + doc, {
    publish: true,
    version: 1,
    domain: "demo.forma.test",
  });
  assert.equal(first.domain, "demo.forma.test");
  project.files["src/App.tsx"] = project.files["src/App.tsx"].replace(
    "Hello, React.",
    "Second release",
  );
  await save(2, doc);
  const second = await post("sharing/" + doc, { publish: true, version: 2 });
  assert.equal(second.path, first.path);
  assert.equal(second.rollback, 1);
  const publicPage = await browser.newPage();
  await publicPage.goto(base.slice(0, -1) + first.path);
  await publicPage.getByText("Second release").waitFor({ timeout: 5000 });
  const rollback = await post("sharing/" + doc, {
    publish: true,
    rollback: true,
  });
  assert.equal(rollback.version, 1);
  await publicPage.reload();
  await publicPage.getByText("Hello, React.").waitFor({ timeout: 5000 });
  const domain = await fetch(base, { headers: { host: "demo.forma.test" } });
  assert((await domain.text()).includes("Hello, React."));
  const git = await p.request.post(base + "web/git", {
    data: { doc, version: 2, push: false },
  });
  assert(git.ok(), (await git.text()).slice(0, 160));
  await Bun.write(dir + "/source.bundle", await git.body());
  assert.equal(
    Bun.spawnSync(["git", "clone", dir + "/source.bundle", dir + "/checkout"])
      .exitCode,
    0,
  );
  assert.equal(
    Bun.spawnSync([
      "git",
      "-C",
      dir + "/checkout",
      "rev-list",
      "--count",
      "HEAD",
    ])
      .stdout.toString()
      .trim(),
    "2",
  );
  assert(
    (await Bun.file(dir + "/checkout/src/App.tsx").text()).includes(
      "Second release",
    ),
  );
  await post("sharing/" + doc, { publish: false });
  assert.equal(
    (await fetch(base, { headers: { host: "demo.forma.test" } })).status,
    404,
  );
  console.log(
    "React TSX, live preview, Tailwind, console, tests, vision, Git, domain, rollback OK",
  );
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
