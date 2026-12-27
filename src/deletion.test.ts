import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("deleting messages preserves artifacts, deleting versions respects ownership, publication and history", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "forma-delete-"));
  try {
    const src = import.meta.dir;
    const proc = Bun.spawn(
      [
        "bun",
        "-e",
        `
      import {db,revision,one,uid} from "${src}/store";
      import {drive,mutateDrive} from "${src}/drive";
      import {deleteItem} from "${src}/deletion";
      import assert from "node:assert/strict";
      db.exec("create table publications(artifact text,chat text,revision text,published integer); create table response_versions(event text,question text); insert into chats(id,owner) values('c','a')");
      const remove=(kind,id,owner="a")=>deleteItem(owner,kind,id,()=>false);
      const doc=uid();
      const save=(base,event)=>revision("c",doc,"Report",[{type:"paragraph",content:"Test content "+event}],base,event);
      const first=save(0,"first"),second=save(1,"second");
      assert.equal(remove("revision",second.id,"b").status,404);
      db.run("insert into publications values(?,?,?,1)",[doc,"c",second.id]);
      assert.equal(remove("revision",second.id).status,409);
      db.run("delete from publications");
      assert.ok(remove("message","second").ok);
      assert.equal(drive("a")[0].version,2);
      assert.equal(remove("revision",second.id).version,1);
      assert.ok(one("select 1 from chunks where source=?",first.id));
      assert.equal(remove("revision",first.id).status,409);
      assert.equal(save(1,"third").version,3);
      db.exec("insert into events values('q','c','user','hello',null,null,'done',null); insert into chunks(chat,source,body) values('c','q','hello'); insert into traces(event,chat) values('q','c')");
      assert.equal(remove("message","q","b").status,404);
      assert.ok(remove("message","q").ok);
      for(const name of ["events where id","chunks where source","traces where event"])assert.ok(!one("select 1 from "+name+"=?","q"));
      for(const id of ["a","b","d"]){
        db.run("insert into assets values(?,?,1)",[id,"c"]);
        db.run("insert into events values(?,?,'assistant','draw',?,null,'done',?)",[id,"c",id,JSON.stringify({op:"generate_image",variationRoot:id==="a"?undefined:"a"})]);
      }
      assert.ok(remove("image","a").ok);
      assert.equal(JSON.parse(one("select task from events where id='d'").task).variationRoot,"b");
      assert.ok(remove("message","d").ok);
      assert.equal(drive("a").filter(e=>e.kind==="image").length,1);
      assert.deepEqual(drive("a")[0].imageEvents,["b","d"]);
      const base=uid(),child=uid(),branch=uid();
      for(const id of [base,child,branch]){
        db.run("insert into assets values(?,?,1)",[id,"c"]);
        db.run("insert into events values(?,?,'assistant','draw',?,?,'done',null)",[id,"c",id,id===base?null:base]);
        if(id===base)assert.ok(mutateDrive("a",{action:"rename",id,name:"Landscape"}).ok);
      }
      const card=drive("a")[0];
      assert.equal(card.id,branch);
      assert.equal(card.name,"Landscape");
      assert.deepEqual(card.imageEvents,[base,child,branch]);
      assert.equal(drive("a").filter(e=>e.kind==="image").length,2);
      db.run("update events set task=? where id=?",[JSON.stringify({op:"edit_image",imageId:base}),child]);
      assert.ok(remove("image",base).ok);
      assert.deepEqual(drive("a")[0].imageEvents,[child,branch]);
      assert.equal(drive("a")[0].name,"Landscape");
      assert.equal(JSON.parse(one("select task from events where id=?",child).task).detached,1);
      assert.ok(mutateDrive("a",{action:"delete",ids:[branch]}).ok);
      assert.equal(drive("a").filter(e=>e.kind==="image").length,1);
      assert.equal(one("select status from events where id=?",branch).status,"artifact_deleted");
      assert.equal(one("select body from events where id=?",branch).body,"Artifact deleted");
      assert.equal(drive("b").length,0);
      db.close();
    `,
      ],
      { cwd, stderr: "pipe", stdout: "pipe" },
    );
    const err = await new Response(proc.stderr).text();
    expect(await proc.exited, err).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
