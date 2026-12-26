import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
test("knowledge isolates owners, unconfirmed entries, links and history", async () => {
  const cwd = mkdtempSync(tmpdir() + "/knowledge-");
  try {
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `
 import assert from "node:assert/strict";
 import {db,uid} from "${import.meta.dir}/store";
 import {drive,mutateDrive} from "${import.meta.dir}/drive";
 import {knowledge,saveKnowledge,knowledgeContext} from "${import.meta.dir}/knowledge";
 db.exec("create table publications(artifact text,chat text,revision text,published integer)");
 const chat=uid(), other=uid();
 db.run("insert into chats(id,owner) values(?, 'a'),(?,'b')",[chat,other]);
 const draft={name:"Test",base:0,parent:null,entries:[],targets:[chat]};
 assert.equal(saveKnowledge("a",{...draft,targets:[other]}).status,400);
 const k=saveKnowledge("a",draft);
 assert.equal(k.version,1);
 assert.equal(knowledge("b",k.id).status,404);
 const first={id:uid(),name:"One",kind:"",text:"hello",status:"confirmed",source:"",links:[],fields:[{key:"Color",value:"Blue"}]};
 const second={...first,links:[],id:uid(),name:"Hidden",status:"proposed"};
 first.links.push({to:second.id,label:"related"});
 const update={...draft,id:k.id,base:1,entries:[first,second]};
 assert.equal(saveKnowledge("a",update).version,2);
 assert.equal(saveKnowledge("a",update).status,409);
 assert.equal(knowledge("a",k.id,1).entries.length,0);
 assert.match(knowledgeContext("a",chat,"One"),/Blue/);
 assert.doesNotMatch(knowledgeContext("a",chat,"One"),/Hidden/);
 assert.equal(knowledgeContext("b",other,"One"),"");
 assert.equal(drive("a")[0].kind,"knowledge");
 assert.equal(drive("a")[0].entryCount,2);
 assert.deepEqual(drive("a")[0].topics,["One","Hidden"]);
 assert.ok(mutateDrive("a",{action:"rename",id:k.id,name:"Renamed"}).ok);
 assert.equal(knowledge("a",k.id).version,3);
 assert.ok(mutateDrive("a",{action:"delete",ids:[k.id]}).ok);
 assert.equal(knowledgeContext("a",chat,"One"),"");
 `,
      ],
      { cwd, stderr: "pipe" },
    );
    expect(await child.exited, await new Response(child.stderr).text()).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
