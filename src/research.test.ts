import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
test("deep research runs inline with citations and no detached job", async () => {
  const cwd = mkdtempSync(tmpdir() + "/forma-research-");
  try {
    const child = Bun.spawn(
      [
        "bun",
        "-e",
        `
 import {config} from "${import.meta.dir}/instance";
 import {researchSteps,listAgents} from "${import.meta.dir}/agents";
 import assert from "node:assert/strict";
 const server=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
 if(new URL(req.url).pathname==="/search")return Response.json({results:[{url:"https://example.org/test",title:"Test",content:"Sample"}]});
 return Response.json({id:"test",model:"test",created:1,choices:[{index:0,message:{role:"assistant",content:"Sample [1]"},finish_reason:"stop"}]});
 }});
 Object.assign(config,{web:"searxng",webUrl:server.url.origin,llmUrl:server.url.origin+"/v1"});
 const state={},steps=[];
 for await(const phase of researchSteps({model:"test",task:"test",research:true},state,new AbortController().signal))steps.push(phase);
 assert.deepEqual([...new Set(steps)],["planning","searching","writing","reviewing","revising"]);
 assert.equal(state.report,"Sample [1]");
 assert.equal(state.sources.length,1);
 assert.equal(listAgents("test").length,0);
 server.stop(true);
 `,
      ],
      { cwd, stderr: "pipe" },
    );
    expect(await child.exited, await new Response(child.stderr).text()).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
