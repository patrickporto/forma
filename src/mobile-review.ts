import { chromium } from "playwright-core";

// Never execute the generated page or let it contact a service during review.
export async function mobileReview(html: string, captures?: Buffer[]) {
  const executablePath = process.env.CHROMIUM_PATH || Bun.which("chromium");
  if (!executablePath) return [];
  const browser = await chromium.launch({
    executablePath,
    chromiumSandbox: true,
    timeout: 5000,
  });
  const timer = setTimeout(() => void browser.close(), 10000);
  try {
    const page = await browser.newPage({
      viewport: { width: 1320, height: 900 },
      javaScriptEnabled: false,
      offline: true,
      serviceWorkers: "block",
    });
    await page.route("**/*", (route) => route.abort());
    await page.setContent(
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'\"><iframe sandbox style=\"border:0;height:844px\"></iframe>",
    );
    const frame = page.frames()[1];
    await frame.setContent(html.replace(/<meta\b[^>]*http-equiv[^>]*>/gi, ""), {
      timeout: 3000,
    });
    const findings = new Map<string, number[]>();
    for (const width of [320, 375, 390, 430, 768, 1280]) {
      await page
        .locator("iframe")
        .evaluate((el, w) => (el.style.width = w + "px"), width);
      const problems = await frame.evaluate(() => {
        const issues = new Set<string>();
        if (
          Math.max(
            document.documentElement.scrollWidth,
            document.body.scrollWidth,
          ) >
          innerWidth + 2
        )
          issues.add("Horizontal overflow");
        const labels = Array.from(
          document.querySelectorAll<HTMLElement>(
            "main :is(h1,h2,h3,p,label),article :is(h1,h2,h3,p,label)",
          ),
        ).slice(0, 180);
        const seen: DOMRect[] = [];
        for (const el of labels) {
          const rect = el.getBoundingClientRect(),
            css = getComputedStyle(el);
          if (
            !rect.width ||
            !rect.height ||
            css.visibility === "hidden" ||
            !el.innerText.trim()
          )
            continue;
          if (
            (["hidden", "clip"].includes(css.overflowY) &&
              el.scrollHeight > el.clientHeight + 3) ||
            (["hidden", "clip"].includes(css.overflowX) &&
              el.scrollWidth > el.clientWidth + 3 &&
              css.textOverflow !== "ellipsis")
          )
            issues.add("Clipped body text");
          if (
            seen.some(
              (b) =>
                Math.min(b.right, rect.right) - Math.max(b.left, rect.left) >
                  12 &&
                Math.min(b.bottom, rect.bottom) - Math.max(b.top, rect.top) > 6,
            )
          )
            issues.add("Overlapping text blocks");
          seen.push(rect);
        }
        for (const el of Array.from(
          document.querySelectorAll("[aria-controls],label[for]"),
        ).slice(0, 150)) {
          const target =
            el.getAttribute("aria-controls") || el.getAttribute("for");
          if (
            target
              ?.split(/\s+/)
              .some((id) => id && !document.getElementById(id))
          )
            issues.add("Missing control target");
        }
        const controls = Array.from(
          document.querySelectorAll<HTMLElement>(
            "button,a[href],select,input,[role=button]",
          ),
        ).slice(0, 200);
        const header = document.querySelector("header");
        const boxes: DOMRect[] = [];
        for (const el of controls) {
          const box = el.getBoundingClientRect();
          if (
            !box.width ||
            !box.height ||
            getComputedStyle(el).visibility === "hidden"
          )
            continue;
          if (
            el.scrollWidth > el.clientWidth + 2 &&
            el.clientWidth &&
            getComputedStyle(el).overflowX === "hidden"
          )
            issues.add("Clipped control text");
          if (innerWidth > 430 || !header?.contains(el)) continue;
          if (box.width < 40 || box.height < 40)
            issues.add("Small header tap targets");
          if (box.right > innerWidth + 1 || box.left < -1)
            issues.add("Header outside viewport");
          if (
            boxes.some(
              (b) =>
                Math.min(b.right, box.right) - Math.max(b.left, box.left) > 3 &&
                Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top) > 3,
            )
          )
            issues.add("Overlapping header controls");
          boxes.push(box);
        }
        if (
          header &&
          ["fixed", "sticky"].includes(getComputedStyle(header).position)
        ) {
          const h = header.getBoundingClientRect();
          const title = document
            .querySelector("main h1")
            ?.getBoundingClientRect();
          if (
            h.height > innerHeight * 0.24 ||
            (title && title.top < h.bottom && title.bottom > h.top)
          )
            issues.add("Header obscures content or is too tall");
        }
        return [...issues];
      });
      for (const issue of problems)
        findings.set(issue, [...(findings.get(issue) ?? []), width]);
    }
    if (captures) {
      for (const width of [390, 1280]) {
        await page
          .locator("iframe")
          .evaluate((el, w) => (el.style.width = w + "px"), width);
        captures.push(
          await page
            .locator("iframe")
            .screenshot({ type: "jpeg", quality: 80, animations: "disabled" }),
        );
      }
    }
    return [...findings].map(
      ([issue, widths]) => issue + " (" + widths.join(", ") + " px)",
    );
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}

let reviewing = false;
export async function reviewWidths(html: string, captures?: Buffer[]) {
  if (reviewing) return [];
  reviewing = true;
  try {
    return await mobileReview(html, captures);
  } catch (error) {
    console.warn(
      "Mobile layout check unavailable",
      error instanceof Error ? error.name : "Error",
    );
    return [];
  } finally {
    reviewing = false;
  }
}
