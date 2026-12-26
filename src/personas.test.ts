import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("personas are private versioned artifacts and chats retain independent snapshots", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "forma-persona-"));
  try {
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `
import assert from "node:assert/strict";
import {db,owned} from "${import.meta.dir}/store";
import {drive,mutateDrive} from "${import.meta.dir}/drive";
import {canLearn,personalContext} from "${import.meta.dir}/memory";
import {personaTurn} from "${import.meta.dir}/persona-runtime";
import {notes,changeNote,castFor,requestsPersona,createPersonaFromChat,personaChoices,mentionProfile,savePersona,startPersona,versions,personaPrompt} from "${import.meta.dir}/personas";
db.exec("create table publications(artifact text,chat text,revision text,published integer)");
const profile={name:"Ari",avatar:"🌙",mode:"character",identity:"Moon explorer",behavior:"Curious",greeting:"Hello",example:""};
const folder=mutateDrive("a",{action:"folder",name:"Cast",parent:null});
const {id}=savePersona("a",{base:0,profile,parent:folder.id});
assert.ok(id);
assert.ok(requestsPersona("Crie uma persona chamada Ari"));
assert.ok(requestsPersona("Create a new persona"));
assert.ok(!requestsPersona("Como criar uma persona?"));
const second=createPersonaFromChat("a",{name:"Zed",mode:"expert",identity:"Physics"});
mutateDrive("a",{action:"star",ids:[second.id],starred:true});
assert.equal(personaChoices("a")[0].id,second.id);
assert.equal(personaChoices("b").length,0);
assert.equal(mentionProfile("b",{id,version:1}),undefined);
assert.match(personaPrompt(mentionProfile("a",{id,version:1}),true),/this reply only/);
assert.equal(drive("a").find(x=>x.id===id).parent,folder.id);
assert.equal(drive("b").length,0);
assert.equal(startPersona("b",id,1).status,404);
assert.equal(savePersona("b",{id,base:1,profile}).status,404);
assert.deepEqual(versions("b",id),[]);
const chat=startPersona("a",id,1).id;
assert.equal(canLearn("a",chat),false);
const [n]=changeNote("a",id,{mode:"character",body:"A blue moon"});
assert.equal(notes("a",id,"expert").length,0);
assert.equal(notes("b",id,"character").length,0);
assert.equal(changeNote("b",id,{mode:"character",id:n.id,remove:true}).status,404);
const snapshot=owned(chat,"a").persona;
const cast=castFor(snapshot,undefined,"Hi",0);
assert.match(personaTurn("a",chat,snapshot,false,"Hi").prompt(cast[0]),/blue moon/);
assert.doesNotMatch(personaTurn("a",chat,snapshot,true,"Hi").prompt(cast[0]),/blue moon/);
changeNote("a",id,{mode:"character",id:n.id,pinned:true,body:"Red moon"});
assert.equal(notes("a",id,"character")[0].pinned,1);
const grp=startPersona("a",id,1,{members:[second],order:"auto",turns:1}).id;
assert.equal(castFor(owned(grp,"a").persona,undefined,"Physics",0)[0].name,"Zed");
assert.equal(JSON.parse(owned(grp,"a").persona).remember,false);
const story=startPersona("a",id,1,{members:[second],order:"story",turns:2,narrator:true}).id;
assert.equal(castFor(owned(story,"a").persona,undefined,"Hi",0)[0].id,"narrator");
assert.equal(await personalContext("a",chat,"Hello"),"");
assert.equal(savePersona("a",{id,base:1,profile:{...profile,mode:"expert",identity:"Physics"}}).version,2);
assert.equal(savePersona("a",{id,base:1,profile}).status,409);
assert.equal(versions("a",id).length,2);
assert.match(personaPrompt(owned(chat,"a").persona),/Moon explorer/);
assert.match(personaPrompt(owned(startPersona("a",id,2).id,"a").persona),/Physics/);
assert.ok(mutateDrive("a",{action:"rename",id,name:"Ada"}).ok);
assert.equal(versions("a",id)[0].name,"Ada");
assert.ok(mutateDrive("a",{action:"delete",ids:[id]}).ok);
assert.equal(versions("a",id).length,0);
assert.equal(notes("a",id,"character").length,0);
assert.match(personaPrompt(owned(chat,"a").persona),/Moon explorer/);
`,
      ],
      { cwd, stderr: "pipe" },
    );
    const error = await new Response(child.stderr).text();
    expect(await child.exited, error).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

import { pngCard, readPngCard } from "./persona-png";
import { exportCard, importCard } from "./persona-card";
test("character cards preserve language and style in both PNG and JSON", async () => {
  const p = {
    name: "Ágata",
    identity: "Viajante",
    mode: "character" as const,
    behavior: "Observadora",
    world: "Marte",
    initiative: 83,
    example: "Olá!",
    greeting: "Oi",
  };
  for (const f of ["V2", "V3"] as const) {
    expect(importCard(exportCard(p, f))).toMatchObject(p);
    const bytes = await pngCard(p, f);
    expect(await readPngCard(bytes)).toMatchObject(p);
    bytes[15] ^= 1;
    await expect(readPngCard(bytes)).rejects.toThrow();
  }
});
