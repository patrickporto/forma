import { test, expect } from "bun:test";
import { downloadSizes } from "./image-options";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("resolution menu deduplicates presets and respects the output limit", () => {
  expect(downloadSizes(1920, 1080).map((s) => s.label)).toEqual(["4K", "8K"]);
  expect(downloadSizes(1024, 1024).map((s) => s.label)).toEqual([
    "2×",
    "4K",
    "4×",
  ]);
  expect(downloadSizes(7680, 4320)).toEqual([]);
});
test("private PNG exports do not create chat events or extra assets", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "forma-export-test-"));
  try {
    const proc = Bun.spawn(
      [
        "bun",
        "-e",
        `
 import {db,one} from "${import.meta.dir}/store";
 import {startExport,nextExport,readExport} from "${import.meta.dir}/image-exports";
 import sharp from "${import.meta.dir}/../node_modules/sharp";
 import assert from "node:assert/strict";
 db.exec("insert into chats(id,owner) values('c','a');insert into assets values('i','c',0)");
 await sharp({create:{width:100,height:50,channels:4,background:"#ff000080"}}).png().toFile("data/i.png");
 const options={model:"lanczos",scale:2};
 assert.equal((await startExport("other","i",options)).status,404);
 const {id}=await startExport("a","i",options);
 assert.equal(readExport("other",id,"download").status,404);
 assert.equal(readExport("a",id,"status").state,"queued");
 await nextExport({}).run();
 const png=readExport("a",id,"download");
 assert.equal(png.status,200);
 const meta=await sharp(await png.arrayBuffer()).metadata();
 assert.deepEqual([meta.width,meta.height,meta.hasAlpha],[200,100,true]);
 assert.equal(one("select count(*) n from events").n,0);
 assert.equal(one("select count(*) n from assets").n,1);
 readExport("a",id,"cancel");
 assert.equal(readExport("a",id,"status").status,404);
 const queued=await startExport("a","i",options);
 readExport("a",queued.id,"cancel");
 assert.equal(nextExport({}),undefined);
 `,
      ],
      { cwd, stderr: "pipe" },
    );
    const error = await new Response(proc.stderr).text();
    expect(await proc.exited, error).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
