import { chromium } from "playwright";
import assert from "node:assert/strict";
import { applyProjectMotion, applySiteMotion } from "./src/site-motion";
import { compileProject } from "./src/project-build";
const files = {
  "src/main.tsx":
    'import {createRoot} from "react-dom/client";createRoot(document.getElementById("root")!).render(<main><h1>News</h1><button>Read</button><dialog>Preview</dialog></main>)',
};
applyProjectMotion(files, true);
const pages = [
  applySiteMotion(
    "<html><head><meta name=viewport content=width=device-width></head><body><h1>News</h1><button>Read</button><dialog>Preview</dialog><details><summary>More</summary><p>Text</p></details></body></html>",
    true,
  ),
  await compileProject({ files, dependencies: [] }),
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  for (const html of pages) {
    const p = await browser.newPage();
    await p.setContent(html);
    const b = p.locator("button");
    await b.hover();
    await p.waitForFunction(
      () =>
        getComputedStyle(document.querySelector("button")!).translate.includes(
          "-2px",
        ),
      null,
      { timeout: 2000 },
    );
    await p.mouse.down();
    await p.waitForFunction(
      () =>
        Number(getComputedStyle(document.querySelector("button")!).scale) < 1,
      null,
      { timeout: 2000 },
    );
    await p.mouse.up();
    await p.evaluate(() => {
      const dialog = document.querySelector("dialog")!;
      dialog.addEventListener("transitionrun", (e) => {
        if (e.propertyName === "opacity") dialog.dataset.entered = "yes";
      });
      dialog.showModal();
    });
    await p.locator("dialog[data-entered=yes]").waitFor({ timeout: 2000 });
    await p.evaluate(() => document.querySelector("dialog")!.close());
    await p.addStyleTag({
      content: "button {transition: transform 450ms linear;}",
    });
    assert.equal(
      await b.evaluate((e) => getComputedStyle(e).transitionDuration),
      "0.45s",
    );
    await p.evaluate(() =>
      document.querySelector("head style:last-child")?.remove(),
    );
    await p.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
      await b.evaluate((e) => getComputedStyle(e).transitionDuration),
      "0s",
    );
    await p.close();
    const mobile = await browser.newPage({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    });
    await mobile.setContent(html);
    await mobile.locator("button").waitFor();
    await mobile.evaluate(() =>
      document.addEventListener("transitionrun", (e) => {
        if (e.propertyName === "scale") document.body.dataset.press = "true";
      }),
    );
    await mobile.locator("button").tap();
    await mobile.waitForFunction(
      () => document.body.dataset.press === "true",
      null,
      { timeout: 2000 },
    );
    await mobile.close();
    console.log(
      "Dialog, custom styles, hover, mouse press, touch press and reduced motion passed",
    );
  }
} finally {
  await browser.close();
}
