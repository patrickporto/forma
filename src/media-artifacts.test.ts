import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { execVideo, probe } from "./video-export";
import { spliceMusic, spliceSpec } from "./music-edit";

test("audio inserts preserve surrounding sections and extensions add duration", async () => {
  const dir = mkdtempSync(tmpdir() + "/forma-splice-");
  try {
    const a = dir + "/a.mp3",
      b = dir + "/b.mp3",
      out = dir + "/out.mp3";
    for (const [file, hz] of [
      [a, 220],
      [b, 330],
    ] as const)
      await execVideo([
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=" + hz + ":duration=4",
        file,
      ]);
    await spliceMusic(a, b, out, { mode: "replace", start: 1, end: 3 });
    expect(Math.abs((await probe(out)).seconds - 4)).toBeLessThan(0.1);
    await spliceMusic(a, b, out, { mode: "extend" });
    expect((await probe(out)).seconds).toBeGreaterThan(7.8);
    expect(
      spliceSpec.safeParse({ mode: "replace", start: 4, end: 2 }).success,
    ).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("media versions stay grouped, editable and owner scoped in the library", async () => {
  const dir = mkdtempSync(tmpdir() + "/forma-media-");
  try {
    const proc = Bun.spawn(
      [
        process.execPath,
        "-e",
        `
 import "${import.meta.dir}/publications";
 import {db,uid} from "${import.meta.dir}/store";
 import {drive,mutateDrive} from "${import.meta.dir}/drive";
 import {mediaHistory,detachMedia} from "${import.meta.dir}/media-catalog";
 import {queueExport,editMusic,enqueueMusic} from "${import.meta.dir}/media";
 import {strict as assert} from "node:assert";
 const a=uid(),b=uid(),c=uid();
 for(const [id,kind,parent] of [[a,"music",null],[b,"music",a],[c,"video",null]])
 db.run("insert into video_jobs(id,owner,prompt,kind,parent,status,settings) values(?,'one','Demo',?,?,'done','{}')",[id,kind,parent]);
 assert.equal(drive("one").length,2);
 assert.equal(drive("two").length,0);
 assert.equal(mediaHistory("two",b).status,404);
 assert.equal(enqueueMusic("two",{prompt:"Demo"},undefined,a).status,404);
 assert.equal(editMusic("two",b,{}).status,404);
 assert.equal(queueExport("two",{shots:[{id:c}]},c).status,404);
 const folder=mutateDrive("one",{action:"folder",parent:null,name:"Album"});
 mutateDrive("one",{action:"move",ids:[a],parent:folder.id});
 mutateDrive("one",{action:"rename",id:a,name:"Overture"});
 const item=drive("one").find(x=>x.id===a);
 assert.equal(item.name,"Overture");assert.equal(item.version,2);assert.equal(item.mediaId,b);assert.equal(item.parent,folder.id);
 assert.equal(mediaHistory("one",b).length,2);
 detachMedia("one",a);
 assert.equal(mediaHistory("one",a)[0].id,b);
 assert.equal(drive("one").find(x=>x.id===a).name,"Overture");
 assert.equal(mutateDrive("one",{action:"delete",ids:[a]}).ok,true);
 assert.equal(mediaHistory("one",b).status,404);
 `,
      ],
      {
        cwd: dir,
        stderr: "pipe",
        env: { ...process.env, COMFY_URL: "http://127.0.0.1:1" },
      },
    );
    const error = await new Response(proc.stderr).text();
    expect(await proc.exited, error).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
