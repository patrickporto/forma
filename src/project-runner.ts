import { chromium } from "playwright-core";
import { z } from "zod";
import { compileProject, validateProject } from "./project-build";
const target = z.string().min(1).max(300);
const suite = z
  .array(
    z.object({
      name: z.string().max(100),
      steps: z
        .array(
          z.union([
            z.object({ click: target }).strict(),
            z.object({ selector: target, fill: z.string().max(3000) }).strict(),
            z
              .object({ selector: target, text: z.string().min(1).max(1000) })
              .strict(),
            z.object({ visible: target }).strict(),
          ]),
        )
        .min(1)
        .max(30),
    }),
  )
  .min(1)
  .max(15);
let running = 0;
export async function runProject(value: unknown, inspect = false) {
  if (running >= 2) throw Error("Browser busy. Try again shortly.");
  const project = validateProject(value);
  const tests = inspect
    ? []
    : suite.parse(JSON.parse(project.files["tests.json"] || "[]"));
  running++;
  try {
    const html = await compileProject(project);
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH || Bun.which("chromium") || undefined,
      chromiumSandbox: true,
      timeout: 10000,
    });
    const timer = setTimeout(() => void browser.close(), 35000);
    try {
      const results: { name: string; ok: boolean; detail: string }[] = [];
      const captures: Buffer[] = [];
      for (const test of inspect
        ? [
            { name: "Mobile", steps: [] },
            { name: "Desktop", steps: [] },
          ]
        : tests) {
        const page = await browser.newPage({
          offline: true,
          serviceWorkers: "block",
          acceptDownloads: false,
          viewport:
            test.name === "Mobile"
              ? { width: 390, height: 844 }
              : { width: 1280, height: 850 },
        });
        page.setDefaultTimeout(3000);
        await page.route("**/*", (r) => r.abort());
        const errors: string[] = [];
        page.on("pageerror", (e) => {
          if (errors.length < 8) errors.push(e.message.slice(0, 400));
        });
        page.on("dialog", (d) => void d.dismiss());
        let step = 0;
        try {
          await page.setContent(
            '<style>body{margin:0}iframe{width:100%;height:100%;border:none;position:fixed}</style><iframe sandbox="allow-scripts"></iframe>',
          );
          await page
            .locator("iframe")
            .evaluate((f: HTMLIFrameElement, html) => {
              f.srcdoc = html;
            }, html);
          const frame = page.frameLocator("iframe");
          await frame.locator("body #root").waitFor({ state: "attached" });
          if (inspect) {
            await page.waitForTimeout(600);
            captures.push(
              await page.screenshot({
                type: "jpeg",
                quality: 82,
                animations: "disabled",
              }),
            );
          } else
            for (const action of test.steps) {
              step++;
              if ("click" in action) await frame.locator(action.click).click();
              else if ("fill" in action)
                await frame.locator(action.selector).fill(action.fill);
              else if ("visible" in action)
                await frame.locator(action.visible).waitFor();
              else
                await frame
                  .locator(action.selector)
                  .filter({ hasText: action.text })
                  .first()
                  .waitFor();
            }
          if (errors.length) throw Error(errors.join("\n"));
          results.push({ name: test.name, ok: true, detail: "" });
        } catch (e) {
          results.push({
            name: test.name,
            ok: false,
            detail: ("Step " + step + " · " + (e as Error).message).slice(
              0,
              650,
            ),
          });
        } finally {
          await page.close().catch(() => {});
        }
      }
      return { results, captures };
    } finally {
      clearTimeout(timer);
      await browser.close();
    }
  } finally {
    running--;
  }
}
