import { chromium } from "playwright-core";
import sharp from "sharp";
import { one } from "./store";

const cache = new Map<string, Buffer | null>();
const pending = new Map<string, Promise<Buffer | null>>();
let queue = Promise.resolve();

export async function renderCover(html: string) {
  const executablePath = process.env.CHROMIUM_PATH || Bun.which("chromium");
  if (!executablePath) return null;
  const browser = await chromium.launch({
    executablePath,
    chromiumSandbox: true,
    timeout: 6000,
  });
  const timer = setTimeout(() => void browser.close(), 8000);
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      javaScriptEnabled: false,
      offline: true,
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    await page.route("**/*", (route) => route.abort());
    await page.setContent(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"><style>body{margin:0}iframe{border:0;width:100%;height:100vh;display:block}</style><iframe sandbox></iframe>`,
    );
    const frame = page.frames()[1];
    await frame.setContent(
      html.replace(/<meta\b[^>]*http-equiv[^>]*>/gi, "") +
        "<style>*{animation:none!important;transition:none!important}::-webkit-scrollbar{display:none} [data-reveal],.reveal{opacity:1!important;transform:none!important}</style>",
      { timeout: 3000 },
    );
    const bytes = await page.screenshot({ timeout: 3000 });
    const thumb = sharp(bytes).resize(640, 360);
    const { channels } = await sharp(bytes).stats();
    if (channels.every((c) => c.stdev < 8)) return null;
    return await thumb.webp({ quality: 82 }).toBuffer();
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}
export async function siteCover(owner: string, id: string) {
  const row = one(
    "select r.body from revisions r join chats c on c.id=r.chat where r.event=? and c.owner=? and c.expires is null and json_extract(r.blocks,'$[0].props.language')='html'",
    id,
    owner,
  );
  if (!row) return new Response(null, { status: 404 });
  if (!cache.has(id) && !pending.has(id)) {
    const job = queue.then(() => renderCover(row.body)).catch(() => null);
    pending.set(id, job);
    queue = job.then((bytes) => {
      pending.delete(id);
      if (cache.size >= 128) cache.delete(cache.keys().next().value!);
      cache.set(id, bytes);
    });
  }
  const bytes = cache.get(id) ?? (await pending.get(id));
  return bytes
    ? new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, no-cache",
        },
      })
    : new Response(null, { status: 204 });
}
