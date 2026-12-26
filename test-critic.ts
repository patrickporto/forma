import assert from "node:assert/strict";
import sharp from "sharp";
import { mobileReview } from "./src/mobile-review";
import { buildSite } from "./src/site-builder";
const mock = Bun.serve({
  port: 0,
  async fetch(req) {
    const body = (await req.json()) as any;
    const parts = body.messages.at(-1).content;
    assert.equal(parts.filter((p: any) => p.type === "image_url").length, 2);
    return Response.json({
      id: "vision",
      model: "test",
      created: 123,
      object: "chat.completion",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify(parts).includes("irrelevant")
              ? "OK"
              : "FIX: Increase title contrast",
          },
          finish_reason: "stop",
        },
      ],
    });
  },
});
try {
  process.env.LLM_URL = mock.url.origin + "/v1";
  process.env.SITE_VISION_MODEL = "test";
  const { inspectShots } = await import("./src/site-critic");
  const html =
    '<!doctype html><html lang="en"><head><title>Example</title><meta name="viewport" content="width=device-width"><style>h1{font-size:clamp(1rem,5vw,4rem);color:#eee}</style></head><body><h1>Example</h1></body></html>';
  const pipeline = buildSite(
    { brief: "News" },
    async (stage) =>
      stage === "design"
        ? "Brief"
        : stage === "repair"
          ? html.replace("#eee", "#111")
          : html,
    async (page) => {
      const captures: Buffer[] = [];
      await mobileReview(page, captures);
      assert.deepEqual(
        await Promise.all(
          captures.map(async (b) => (await sharp(b).metadata()).width),
        ),
        [390, 1280],
      );
      return inspectShots(
        captures,
        page.includes("#111") ? "irrelevant" : "News",
        new AbortController().signal,
      );
    },
  );
  let result = await pipeline.next();
  while (!result.done) result = await pipeline.next();
  assert.ok(result.value.html.includes("#111"));
  assert.equal(result.value.pending, 0);
  console.log("Real mobile/desktop captures and simulated visual repair OK");
} finally {
  mock.stop(true);
}
