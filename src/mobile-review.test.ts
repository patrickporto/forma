import { test, expect } from "bun:test";
import { mobileReview } from "./mobile-review";
test.skipIf(!Bun.which("chromium") && !process.env.CHROMIUM_PATH)(
  "mobile review measures overflow, header overlap and small controls without running scripts",
  async () => {
    const result = await mobileReview(
      `<!doctype html><style>body{margin:0}button{position:absolute;top:0;left:0;width:24px;height:24px}</style><header><button>A</button><button>B</button></header><main style="width:400px">Page</main><script>document.body.replaceChildren()</script>`,
    );
    expect(result).toContain("Horizontal overflow (320, 375, 390 px)");
    expect(result).toContain(
      "Overlapping header controls (320, 375, 390, 430 px)",
    );
    expect(result).toContain(
      "Small header tap targets (320, 375, 390, 430 px)",
    );
  },
  15000,
);
