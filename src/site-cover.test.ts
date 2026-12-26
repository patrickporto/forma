import { test, expect } from "bun:test";
import sharp from "sharp";
import { renderCover } from "./site-cover";
test.skipIf(!Bun.which("chromium") && !process.env.CHROMIUM_PATH)(
  "site covers render offline without scripts and skip blank pages",
  async () => {
    const cover = await renderCover(
      "<style>body{margin:0;background:#142638}main{background:#eee;height:50vh}</style><main>Preview</main><script>document.body.replaceChildren()</script>",
    );
    expect(cover).toBeTruthy();
    expect(await sharp(cover!).metadata()).toMatchObject({
      width: 640,
      height: 360,
      format: "webp",
    });
    expect(await renderCover("<canvas></canvas>")).toBeNull();
  },
  20000,
);
