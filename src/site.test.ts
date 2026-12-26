import { SiteCut, completeSite } from "./site-completion";
import { test, expect } from "bun:test";
import { buildSite } from "./site-builder";
import { reviewSite } from "./site-review";
import { markElements, describe, patch } from "./site-visual";
const page =
  '<!doctype html><html lang="pt"><head><title>Jornal</title><meta name="viewport" content="width=device-width"><style>h1{font-size:clamp(1rem,5vw,4rem)}</style></head><body><h1>Olá</h1></body></html>';
async function execute(...results: string[]) {
  const stages: string[] = [];
  const pipeline = buildSite({ brief: "Jornal" }, async (stage) => {
    stages.push(stage);
    return results.shift()!;
  });
  for (;;) {
    const step = await pipeline.next();
    if (step.done) return { ...step.value, stages };
  }
}
test("builds in two stages and skips unnecessary repairs", async () => {
  const site = await execute(
    "Plano",
    "\x60\x60\x60html\n" + page + "\n\x60\x60\x60",
  );
  expect(site.stages).toEqual(["design", "implementation"]);
  expect(site.html).toContain("data-forma-base");
  expect(site.pending).toBe(0);
});
test("rejects persistent errors and keeps the best valid candidate", async () => {
  const broken = page.replace("</body>", "<script>function (</script></body>");
  expect(reviewSite(broken).errors.join()).toContain("JavaScript");
  expect(reviewSite(page.replace("h1{", "h1{{")).errors.join()).toContain(
    "CSS",
  );
  await expect(execute("Plano", broken, broken)).rejects.toThrow(
    "Site not saved",
  );
  const site = await execute("Plano", page.replace("h1>", "h2>"), broken);
  expect(site.stages.at(-1)).toBe("repair");
  expect(site.html).not.toContain("function (");
});
test("visual editing preserves markup, events and special characters", () => {
  const src =
    '<main><button id="x" style="margin:0" onclick="f()">Olá</button></main><script>function f(){}</script>';
  const { elements } = markElements(src);
  const button = describe(elements.get(6)!);
  expect(describe(elements.get(0)!).text).toBeUndefined();
  const html = patch(src, button, "<b>&", { color: "red" });
  expect(html).toContain("&lt;b>&amp;");
  expect(html).toContain("margin:0;color:red");
  expect(html).toContain('onclick="f()"');
  expect(html).not.toContain("data-forma-target");
});

import { designEvidence } from "./site-direction";
test("revision planning recovers late CSS tokens without importing executable content", () => {
  const input = page.replace(
    "</head>",
    "<script>" +
      "x".repeat(5000) +
      "</script><style>:root{--ink:#113355}.banner{border-radius:13px}</style></head>",
  );
  const evidence = designEvidence(input);
  expect(evidence.tokens["--ink"]).toBe("#113355");
  expect(evidence.rules.join(" ")).toContain("13px");
  expect(evidence.headings).toContain("Olá");
  expect(JSON.stringify(evidence)).not.toContain("xxxxx");
});
test("review checks focus, accessible names, ARIA references and zoom", () => {
  const issues = reviewSite(
    page
      .replace("width=device-width", "width=device-width,user-scalable=no")
      .replace(
        "</body>",
        '<button tabindex="2" aria-describedby="absent"><svg aria-hidden="true"></svg></button></body>',
      ),
  ).advice.join(" ");
  for (const text of ["zoom", "tabindex", "accessible name", "ARIA"])
    expect(issues).toContain(text);
  expect(
    reviewSite(
      page.replace(
        "</body>",
        '<button onclick="print()"><span>Print</span></button></body>',
      ),
    ).advice,
  ).toEqual([]);
});

test("a second targeted correction runs only for remaining blocking errors", async () => {
  const first = page.replace("</body>", "<script>const = ;</script></body>");
  const second = page.replace("</body>", "<script>let a = ;</script></body>");
  const result = await execute("Plan", first, second, page);
  expect(result.stages).toEqual([
    "design",
    "implementation",
    "repair",
    "repair",
  ]);
  expect(result.html).toContain("Jornal");
});

test("resumes a truncated site mid-token without losing the original prefix", async () => {
  const at = page.indexOf("Olá") + 1;
  const stages: string[] = [];
  const pipeline = buildSite(
    { brief: "Jornal" },
    async (stage, role, prompt) => {
      stages.push(stage);
      if (stage === "design") return "plan";
      if (stages.length === 2) throw new SiteCut(page.slice(0, at));
      expect(JSON.parse(prompt).exactTail).toBe(page.slice(0, at));
      return page.slice(at - 42);
    },
  );
  let result = await pipeline.next();
  while (!result.done) result = await pipeline.next();
  expect(result.value.html).toContain("<h1>Olá</h1>");
  expect(stages).toEqual(["design", "implementation", "implementation"]);
});

test("retries once with reduced effort when the cut left no markup", async () => {
  const attempts: boolean[] = [];
  const site = completeSite(
    async (_, role, prompt, budget, retry) => {
      attempts.push(!!retry);
      expect(prompt).toBe("brief");
      if (!retry) throw new SiteCut("");
      return page;
    },
    "implementation",
    "role",
    "brief",
    8192,
  );
  await site.next();
  expect((await site.next()).value).toBe(page);
  expect(attempts).toEqual([false, true]);
});

import {
  applySiteMotion,
  applyProjectMotion,
  wantsMotion,
  motionCSS,
} from "./site-motion";
test("generated pages carry motion once, with a static opt-out", async () => {
  const { html } = await execute("Brief", page);
  expect(html).toContain(motionCSS);
  expect(applySiteMotion(html, true)).toBe(html);
  expect(reviewSite(html).errors).toEqual([]);
  for (const request of [
    "Sem microanimações",
    "Remove all animations",
    "Não use transições",
    "no motion",
  ]) {
    expect(applySiteMotion(html, wantsMotion(request))).not.toContain(
      "data-forma-motion",
    );
  }
});
test("generated React projects keep editable motion defaults", () => {
  const files: Record<string, string> = { "src/main.tsx": "import './App'" };
  applyProjectMotion(files, true);
  applyProjectMotion(files, true);
  expect(files["src/main.tsx"].match(/forma-motion/g)).toHaveLength(1);
  applyProjectMotion(files, false);
  expect(files).toEqual({ "src/main.tsx": "import './App'" });
});
