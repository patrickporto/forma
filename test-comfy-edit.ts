import sharp from "sharp";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:3197/";
let cookie = "";
async function call(path: string, body?: any, method = body ? "POST" : "GET") {
  const r = await fetch(base + path, {
    method,
    headers: {
      cookie,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  assert(r.ok, path + " " + r.status);
  return r;
}
cookie = (await call("session", { fingerprint: crypto.randomUUID() })).headers
  .get("set-cookie")!
  .split(";")[0];
const chat = crypto.randomUUID();
await call("chats", { id: chat, temporary: false });
try {
  async function fixture(mask: boolean) {
    const svg =
      '<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">' +
      (mask ? "" : '<rect width="512" height="512" fill="white"/>') +
      '<circle cx="256" cy="256" r="130" fill="red"/></svg>';
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const f = new FormData();
    f.append("chat", chat);
    f.append("image", new Blob([png], { type: "image/png" }), "fixture.png");
    return ((await (await call("upload", f)).json()) as any).id;
  }
  const image = await fixture(false),
    mask = await fixture(true);
  const { id } = (await (
    await call("image-edits", {
      chat,
      image,
      mask,
      instruction:
        "Change the red circle to blue. Keep a solid flat blue circle on a white background.",
    })
  ).json()) as any;
  let last = "";
  for (let i = 0; i < 390; i++) {
    const row = ((await (await call("workspace")).json()) as any).events.find(
      (e: any) => e.id === id,
    );
    if (row.status !== last) console.log((last = row.status));
    if (row.status === "failed") throw Error(row.body);
    if (row.status === "done") {
      assert.equal(row.parent, image);
      const data = await sharp(
        await (await call("image/" + row.image)).arrayBuffer(),
      )
        .removeAlpha()
        .raw()
        .toBuffer();
      let altered = 0,
        outside = 0;
      for (let j = 0; j < 512 * 512; j++) {
        const d = Math.hypot((j % 512) - 256, Math.floor(j / 512) - 256);
        if (d < 125 && data[j * 3 + 2] > 50) altered++;
        if (d > 133 && data[j * 3 + 1] !== 255) outside++;
      }
      console.log({
        altered,
        outside,
        center: [...data.slice(393984, 393987)],
      });
      assert.equal(outside, 0);
      assert(altered > 1000);
      break;
    }
    if (i === 389) throw Error("Timeout");
    await Bun.sleep(2000);
  }
} finally {
  await call("chats/" + chat, undefined, "DELETE");
}
