import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
test("styles isolate owners and preserve history", async () => {
  const cwd = mkdtempSync(tmpdir() + "/styles-");
  try {
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `
 import assert from "node:assert/strict";
 import {db,uid} from "${import.meta.dir}/store";
 import {drive,mutateDrive} from "${import.meta.dir}/drive";
 import {saveStyle,getStyle,listStyles} from "${import.meta.dir}/style-store";
 db.exec("create table publications(artifact text,chat text,revision text,published integer)");
 const catalog={models:[{id:"q",loras:["ink"]}]};
 const data={name:"Ink",version:0,description:"",keywords:"",prompt:"",cover:"",shared:false,profiles:[{model:"q",loras:[{name:"ink",strength:.6}]}],ratio:"",baseStyle:"auto"};
 const item=saveStyle("a",false,data,catalog);
 assert.equal(getStyle("b",item),undefined);
 assert.throws(()=>saveStyle("b",false,item,catalog));
 assert.throws(()=>saveStyle("b",false,{...data,shared:true},catalog));
 saveStyle("a",true,{...data,shared:true},catalog);
 assert.equal(listStyles("b").length,1);
 assert.equal(drive("a")[0].kind,"style");
 assert.ok(mutateDrive("a",{action:"rename",id:item.id,name:"Blue"}).ok);
 assert.equal(getStyle("a",item).name,"Ink");
 assert.equal(getStyle("a",{...item,version:2}).name,"Blue");
 assert.throws(()=>saveStyle("a",false,item,catalog));
 assert.ok(mutateDrive("a",{action:"delete",ids:[item.id]}).ok);
 assert.equal(getStyle("a",item),undefined);
 `,
      ],
      { cwd, stderr: "pipe" },
    );
    expect(await child.exited, await new Response(child.stderr).text()).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
import { blend, matchStyle, type StylePreset } from "./style-presets";
test("match whole phrases and combine weights on a common model", () => {
  const style: StylePreset = {
    id: "a",
    name: "Ink",
    version: 1,
    description: "",
    keywords: "tinta, céu azul",
    prompt: "",
    cover: "",
    shared: false,
    profiles: [{ model: "q", loras: [{ name: "ink", strength: 0.6 }] }],
    ratio: "",
    baseStyle: "auto",
  };
  expect(matchStyle([style], "CEU AZUL")).toBe(style);
  expect(matchStyle([style], "tintas")).toBeUndefined();
  const other = { ...style, profiles: [{ model: "k", loras: [] }] };
  expect(blend([style, other])).toBeUndefined();
  expect(blend([style, style], 0.5)?.loras).toEqual([
    { name: "ink", strength: 0.3 },
  ]);
});
