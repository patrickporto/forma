import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  bindingsFor,
  referencePrompt,
  resolveMentions,
} from "./artifact-references";

test("role and influence follow the selected asset across reordering and edits", () => {
  const bindings = bindingsFor(
    ["sky", "face"],
    [{ id: "face", role: "Character", influence: "Strong" }],
  );
  expect(referencePrompt(bindings, 1)).toContain(
    "Reference image 3: strong influence for character identity",
  );
  expect(bindingsFor(["face"], bindings)[0].role).toBe("Character");
});

test("image references pin only owned versions and roll back failed imports", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "forma-refs-"));
  try {
    const src = import.meta.dir;
    const result = Bun.spawnSync(
      [
        "bun",
        "-e",
        `
      import {db,one} from "${src}/store";
      import {file} from "${src}/images";
      import {canReference,withReferences} from "${src}/reference-store";
      import {unlinkSync,existsSync} from "node:fs";
      import assert from "node:assert/strict";
      for(const [chat,owner,expires] of [["source","a",null],["dest","a",null],["other","b",null],["private","a",Date.now()+50000]]){
        db.run("insert into chats(id,owner,project,expires) values(?,?,?,?)",[chat,owner,chat,expires]);
        db.run("insert into assets values(?,?,1)",[chat,chat]);
        db.run("insert into events values(?,?,'assistant','',?,null,'done',null)",[chat,chat,chat]);
      }
      assert(!canReference("a","dest",["other"]));
      assert(!canReference("a","dest",["private"]));
      assert(!canReference("a","dest",["source","source"]));
      assert(canReference("a","dest",["source","dest"]));
      await Bun.write(file("source"),"fixture");
      let failed;
      assert.throws(()=>withReferences("a","dest",["source"],[],([id])=>{failed=id;throw Error("rollback")}));
      assert(failed && !existsSync(file(failed)) && !one("select id from assets where id=?",failed));
      const id=withReferences("a","dest",["source"],[],([id],bindings)=>{
        assert.equal(bindings[0].sourceId,"source");
        return id;
      });
      unlinkSync(file("source"));
      assert.equal(await Bun.file(file(id)).text(),"fixture");
      assert.equal(one("select chat from assets where id=?",id).chat,"dest");
    `,
      ],
      { cwd, stderr: "pipe" },
    );
    expect(result.stderr.toString()).toBe("");
    expect(result.exitCode).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("mentions preserve numbering with shared name prefixes", () => {
  const refs = bindingsFor(["a", "b"]);
  refs[0].alias = "Sky";
  refs[1].alias = "Sky blue";
  expect(resolveMentions("@Sky blue, @Sky and @Skyline", refs)).toBe(
    "reference image 2, reference image 1 and @Skyline",
  );
});
