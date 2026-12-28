import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { Database } from "bun:sqlite";
import sharp from "sharp";
test("sessions, projects, revisions, retrieval, deletion and expiration", async () => {
  const dir = mkdtempSync(tmpdir() + "/forma-");
  let context = "",
    system = "";
  let imageChoice = "";
  let effort: string | undefined;
  const inspected: string[] = [];
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let initializationAttempts=0,deniedAttempts=0
  const calls:string[]=[];
  const mock = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      if(req.url.endsWith("/mcp")){
        if(req.method!=="POST")return new Response(null,{status:405})
        const {id,method,params}=await req.json() as any
        if(method==="initialize"&&req.headers.get("authorization")==="Bearer retry"&&++initializationAttempts===1)return new Response("transient",{status:503})
        if(method==="initialize"&&req.headers.get("authorization")==="Bearer rejected"){deniedAttempts++;return new Response("private detail",{status:401})}
        const respond=(result:unknown)=>Response.json({jsonrpc:"2.0",id,result})
        if(method==="server/discover")return Response.json({jsonrpc:"2.0",id,error:{code:-32601,message:"Method not found"}})
        if(method==="initialize")return respond({protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:"catalog",version:"1"}})
        if(method==="tools/list")return respond({tools:["lookup","change","hidden"].map(name=>({name,inputSchema:{type:"object",properties:{tag:{type:"string"},cursor:{type:"string"},status:{type:"string",enum:["open","done"]}}},annotations:{readOnlyHint:name==="lookup"}}))})
        if(method==="tools/call" && params.arguments.tag==="pages"){
          const {cursor,status}=params.arguments
          return respond({structuredContent:{items:[{title:cursor==="secret-next"?"second":"first",status:status??"open"}],nextCursor:cursor?null:"secret-next",total:2},content:[]})
        }
        if(method==="tools/call" && params.arguments.tag==="slow"){await Bun.sleep(1500);return respond({content:[]})}
        if(method==="tools/call" && params.arguments.tag==="unavailable")return new Response("private detail",{status:503})
        if(method==="tools/call"){calls.push(params.name+":"+params.arguments.tag);return respond({content:[{type:"text",text:"record-4856"}]})}
        return new Response(null,{status:202})
      }
      if(req.url.endsWith("/models"))return Response.json({data:[{id:"test"}]});
      const b = (await req.json()) as any;
      if(b.messages?.[0]?.content?.startsWith?.("You are a spreadsheet assistant"))return Response.json({id:"formula",created:1,model:"test",choices:[{index:0,message:{role:"assistant",content:"=SUM(A2:A5)"},finish_reason:"stop"}]});
      if(!b.stream && ["outline","save_whiteboard"].includes(b.tool_choice?.function?.name)){
        const name=b.tool_choice.function.name;
        const args=name==="outline"?{title:"Launch plan",sections:[{heading:"First steps",points:["<one>","two"]}]}:{title:"Launch",action:"update",nodes:[{type:"note",id:"idea",text:"Refined idea",x:10,y:10}]};
        return Response.json({id:"board",created:1,model:"test",choices:[{index:0,message:{role:"assistant",content:null,tool_calls:[{id:"board1",type:"function",function:{name,arguments:JSON.stringify(args)}}]},finish_reason:"tool_calls"}]});
      }
      if (req.url.endsWith("/embeddings"))
        return Response.json({
          data: b.input.map((_: string, i: number) => ({
            index: i,
            embedding: [1, 0.5, 0.1],
          })),
        });
      if (!b.stream && b.messages[0].content.startsWith("Extract durable")) {
        const { message } = JSON.parse(b.messages.at(-1).content);
        inspected.push(message);
        if (message.includes("delayed")) {
          started.resolve();
          await release.promise;
        }
        const facts = [
          ["name", "Meu nome é Lívia"],
          ["responses", "Prefiro respostas breves"],
          ["responses", "Prefiro respostas detalhadas"],
          ["preferred_editor", "no meu dia a dia só uso Neovim"],
          ["preferred_editor", "agora meu editor padrão é Zed"],
          ["occupation", "Trabalho como astronauta"],
        ]
          .filter(
            ([, quote]) =>
              message.includes(quote) || quote.includes("astronauta"),
          )
          .map(([topic, quote]) => ({ topic, quote }));
        return Response.json({
          id: "memory",
          created: 1,
          model: "test",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: JSON.stringify({ facts }),
              },
              finish_reason: "stop",
            },
          ],
        });
      }
      if (!b.stream && b.messages[0].content.startsWith("Design or refine"))
        return Response.json({
          id: "draft",
          created: 1,
          model: "test",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: JSON.stringify({
                  name: "Mira",
                  mode: "expert",
                  identity: "Botanist",
                }),
              },
              finish_reason: "stop",
            },
          ],
        });
      if (!b.stream && b.messages[0].content.startsWith("Write original singable lyrics"))
        return Response.json({id:"lyrics",created:1,model:"test",choices:[{index:0,message:{role:"assistant",content:"[Verse]\nA janela se abriu\nE o gato fugiu"},finish_reason:"stop"}]});
      if (!b.stream)
        return Response.json({
          id: "t",
          created: 1,
          model: "test",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "Plano de escrita" },
              finish_reason: "stop",
            },
          ],
        });
      effort = b.reasoning_effort;
      system = JSON.stringify(b.messages[0]);
      context = JSON.stringify(b.messages.at(-1));
      const doc = b.messages.at(-1).content.toString().endsWith("escreva");
      const lookup=context.includes("change books in catalog")?"change":context.includes("find books in catalog")?"lookup":"";
      const generate = lookup ? b.tools?.find((x:any)=>x.function.name.endsWith("_"+lookup))?.function.name : b.tool_choice==="required" && b.tools.some((t:any)=>t.function.name==="ask_user") ? "ask_user" : b.tool_choice?.function?.name;
      if (generate)
        imageChoice = b.tools.map((t: any) => t.function.name).join(",");
      const delta = generate
        ? {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: "callImage",
                type: "function",
                function: {
                  name: generate,
                  arguments: JSON.stringify(
                    lookup?{tag:"books"}:generate==="save_tasks"?{action:"create",title:"Tasks",items:[{content:"Review plans",priority:1}]}:generate==="save_presentation"?{title:"Launch",action:context.includes("Atualize a apresentação")?"update":"create",theme:"Forest",slides:[{title:"Launch",body:"Example",notes:"private note"},{title:"Next",body:"Step 2"}]}:generate==="save_whiteboard"?{title:"Launch",action:context.includes("Atualize o quadro")?"update":"create",nodes:[{type:"note",id:"idea",text:"First idea",x:20,y:20}]}:generate==="save_spreadsheet" ? {action:context.includes("Atualize a planilha")?"update":"create",title:"Expenses",rows:[["Cost","Tax"],[100,"=A2*0.1"]]} : generate === "ask_user" ? {questions:[{id:"tone",type:"single",title:"Mood?",options:[{label:"Soft"},{label:"Bright"}]}]} : generate === "save_persona"
                      ? { name: "Ada", mode: "expert", identity: "Math tutor" }
                      : {
                          prompt: "forest",
                          aspectRatio: "1:1",
                        },
                  ),
                },
              },
            ],
          }
        : doc
          ? {
              role: "assistant",
              tool_calls: [
                {
                  index: 0,
                  id: "call1",
                  type: "function",
                  function: {
                    name: "save_document",
                    arguments: JSON.stringify({
                      action: "create",
                      title: "Plano",
                      blocks: [
                        {
                          type: "heading",
                          props: { level: 2 },
                          content: "Orquídea verde",
                        },
                        {
                          type: "bulletListItem",
                          content: [
                            {
                              type: "text",
                              text: "item",
                              styles: { bold: true },
                            },
                          ],
                        },
                      ],
                    }),
                  },
                },
              ],
            }
          : {
              role: "assistant",
              content:
                context.includes("record-4856")?"Found record-4856":"<summary>Verifiquei os dados.</summary>\n|Teste|Valor|\n|---|---|\n|A|1|",
            };
      return new Response(
        [delta, {}]
          .map(
            (d, i) =>
              "data: " +
              JSON.stringify({
                id: "a",
                model: "teste",
                choices: [
                  {
                    index: 0,
                    delta: d,
                    finish_reason: i
                      ? doc || generate
                        ? "tool_calls"
                        : "stop"
                      : null,
                  },
                ],
              }) +
              "\n\n",
          )
          .join("") + "data: [DONE]\n\n",
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
  });
  const server = Bun.spawn([process.execPath, import.meta.dir + "/server.ts"], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: "0",
      COMFY_URL: "http://127.0.0.1:1",
      LLM_URL: mock.url.href + "v1",
      EMBEDDING_MODEL: "test",
    },
    stdout: "pipe",
  });
  try {
    const host = new TextDecoder()
      .decode((await server.stdout.getReader().read()).value)
      .trim();
    const setup = await fetch(host + "auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "setup",
        email: "admin@example.test",
        password: crypto.randomUUID(),
      }),
    });
    expect(setup.ok).toBe(true);
    async function session() {
      const res = await fetch(host + "session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fingerprint: "mesmo-navegador" }),
      });
      const cookie = res.headers.get("set-cookie")!.split(";")[0];
      return (path: string, body?: any, method = body ? "POST" : "GET") =>
        fetch(host + path, {
          method,
          headers: {
            cookie,
            ...(body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: body instanceof FormData ? body : JSON.stringify(body),
        });
    }
    const a = await session(),
      b = await session();
    const rules = { generation: [], editing: null };
    expect((await a("image-routing", rules)).status).toBe(403);
    expect((await b("image-preferences", {})).status).toBe(403);
    const adminCookie = setup.headers.get("set-cookie")!.split(";")[0];
    const manage = (path:string,body?:unknown,cookie=adminCookie)=>fetch(host+path,{
      method:body?"POST":"GET", headers:{cookie,"Content-Type":"application/json"},body:JSON.stringify(body)
    });
    const credentials={email:"pending@example.test",password:crypto.randomUUID()};
    const auth=(action:string)=>manage("auth",{action,...credentials},"");
    expect((await auth("register")).status).toBe(403);
    expect((await manage("instance",{registration:true})).ok).toBe(true);
    const pending=await auth("register");
    expect(pending.status).toBe(202);
    expect(pending.headers.has("set-cookie")).toBe(false);
    expect((await auth("login")).status).toBe(403);
    const members=await (await manage("instance/users")).json() as any[];
    const member=members.find(x=>x.email===credentials.email);
    expect(member.status).toBe("pending");
    expect(member.password).toBeUndefined();
    const transition=(action:string,id=member.id)=>manage("instance/users",{id,action});
    expect((await a("instance/users")).status).toBe(403);
    expect((await a("instance/users",{id:member.id,action:"approve"})).status).toBe(403);
    expect((await transition("disable",members.find(x=>x.admin).id)).status).toBe(409);
    expect((await transition("approve")).ok).toBe(true);
    const sessionCookie=(await auth("login")).headers.get("set-cookie")!.split(";")[0];
    expect((await manage("workspace",undefined,sessionCookie)).ok).toBe(true);
    expect((await transition("disable")).ok).toBe(true);
    expect((await auth("login")).status).toBe(403);
    expect((await transition("enable")).ok).toBe(true);
    expect((await manage("workspace",undefined,sessionCookie)).status).toBe(401);
    expect((await auth("login")).ok).toBe(true);
    const loggedIn=(await auth("login")).headers.get("set-cookie")!.split(";")[0];
    const connection={name:"books",url:"https://example.org/mcp",key:crypto.randomUUID(),tools:["find"]};
    expect((await a("mcp/personal")).status).toBe(403);
    for(const url of ["http://example.org","https://127.0.0.1","https://169.254.169.254"])
      expect((await manage("mcp/personal",[{...connection,url}],loggedIn)).status).toBe(400);
    for(const timeoutSeconds of [0,601,1.5])
      expect((await manage("mcp/personal",[{...connection,timeoutSeconds}],loggedIn)).status).toBe(400);
    const savedServers=await manage("mcp/personal",[{...connection,timeoutSeconds:90}],loggedIn);
    expect((await (await manage("mcp/personal",undefined,loggedIn)).json() as any).servers[0].timeoutSeconds).toBe(90);
    expect(savedServers.ok).toBe(true);
    expect(await savedServers.text()).not.toContain(connection.key);
    expect(await (await manage("mcp/tools",undefined,loggedIn)).json()).toEqual(["me:books/find"]);
    expect(await (await manage("mcp/tools")).json()).toEqual([]);
    expect((await manage("mcp/discover",connection,loggedIn)).status).toBe(403);
    expect((await manage("mcp/personal",[],loggedIn)).ok).toBe(true);
    expect(await (await manage("mcp/tools",undefined,loggedIn)).json()).toEqual([]);
    expect((await a("account",{name:"Guest"})).status).toBe(403);
    expect((await manage("account",{name:"  "},loggedIn)).status).toBe(400);
    expect(await (await manage("account",{name:"  Ana Lima  "},loggedIn)).json()).toEqual({name:"Ana Lima"});
    const profile=await (await manage("session",{fingerprint:"browser-test"},loggedIn)).json() as any;
    expect(profile.user.name).toBe("Ana Lima");
    const otherSession=(await auth("login")).headers.get("set-cookie")!.split(";")[0];
    const password=crypto.randomUUID();
    expect((await manage("account",{current:"wrong",password},loggedIn)).status).toBe(403);
    expect((await manage("account",{current:credentials.password,password},loggedIn)).ok).toBe(true);
    expect((await manage("workspace",undefined,loggedIn)).ok).toBe(true);
    expect((await manage("workspace",undefined,otherSession)).status).toBe(401);
    expect((await auth("login")).status).toBe(401);
    expect((await manage("auth",{action:"login",email:credentials.email,password},"")).ok).toBe(true);
    expect((await manage("instance",{registration:false})).ok).toBe(true);
    expect(
      (
        await fetch(host + "image-routing", {
          method: "POST",
          headers: { cookie: adminCookie, "Content-Type": "application/json" },
          body: JSON.stringify(rules),
        })
      ).status,
    ).toBe(200);
    const project = (
      (await (await a("projects", { name: "Livros" })).json()) as any
    ).id;
    const folder = await (await a("drive", {action:"folder", name:"Drafts", parent:null})).json() as any;
    expect(folder.id).toBeTruthy();
    const libraryDraft = {
      chat: crypto.randomUUID(), library: {parent:folder.id, project},
      base: 0, title: "Notes", blocks: [{type:"paragraph", content:"First draft"}],
    };
    expect((await b("docs", {...libraryDraft, library:{parent:folder.id}})).status).toBe(404);
    expect((await b("docs", {...libraryDraft, library:{parent:null, project}})).status).toBe(404);
    const firstRevision = await (await a("docs", libraryDraft)).json() as any;
    expect(firstRevision.version).toBe(1);
    async function checkLive(id:string,kind:string){
      const path="live/"+id+"/links";
      const create={action:"create",days:7,permission:"view",audience:"anyone"};
      expect((await b(path,create)).status).toBe(404);
      const result=await (await a(path,create)).json() as any;
      expect(result.kind).toBe(kind);
      const view=result.links[0].token;
      const sync={client:crypto.randomUUID(),seq:0,token:view};
      const anonymous=(input:any,cookie="")=>fetch(host+"live/sync",{method:"POST",headers:{"Content-Type":"application/json",cookie},body:JSON.stringify(input)});
      const snapshot=await (await anonymous(sync)).json() as any;
      expect(snapshot.permission).toBe("view");
      expect((await b("live/sync",{...sync,content:[]})).status).toBe(403);
      expect((await b("live/sync",{client:sync.client,seq:0,doc:id})).status).toBe(404);
      const member=await (await a(path,{...create,audience:"members",permission:"edit"})).json() as any;
      const token=member.links[1].token;
      expect((await anonymous({...sync,token})).status).toBe(401);
      expect((await anonymous({...sync,token},adminCookie)).ok).toBe(true);
      const edit=(await (await a(path,{...create,permission:"edit"})).json() as any).links[2].token;
      if(kind==="document"||kind==="sheet"||kind==="todo"){
       const content=kind==="todo"?snapshot.content.map((x:any)=>({...x,title:"Changed"})):kind==="sheet"?[["=2+2"]]:[{type:"paragraph",content:"Changed"}];
       const change={...sync,seq:snapshot.seq,token:edit,content};
       expect((await anonymous(change)).ok).toBe(true);
       const stale=await (await anonymous(change)).json() as any;
       expect(stale.seq).toBe(snapshot.seq+1);
       expect(JSON.stringify(stale.content)).toContain(kind==="sheet"?"=2+2":"Changed");
      }else{
       expect(snapshot.html).toContain("snapshot");
       expect(snapshot.html).not.toContain("private note");
       const req={token:view,seq:0,client:sync.client,camera:{x:0,y:0,zoom:1}};
       expect((await b(kind+"/sync",req)).status).toBe(403);
       expect((await b(kind+"/sync",{...req,token})).status).toBe(401);
       expect((await b(kind+"/sync",{...req,token:edit})).ok).toBe(true);
      }
      await a(path,{action:"revoke",token:edit});
      expect((await anonymous({...sync,token:edit})).status).toBe(404);
      expect((await anonymous(sync)).ok).toBe(true);
    }
    await checkLive(firstRevision.doc,"document");
    const destination = {doc:firstRevision.doc,repo:"example/first-site"};
    expect((await b("web/repository",destination)).ok).toBe(false);
    expect((await a("web/repository",{...destination,repo:"../bad"})).ok).toBe(false);
    expect((await a("web/repository",destination)).ok).toBe(true);
    expect(await (await a("web/repository/"+destination.doc)).json()).toEqual({repo:destination.repo});
    expect(await (await b("web/repository/"+destination.doc)).json()).toEqual({repo:""});
    const completion=await a("web/assist",{task:"complete",model:"test",file:"src/App.tsx",prefix:"const x=",suffix:";",language:"en",context:"",instruction:"",selection:""});
    expect(await completion.json()).toEqual({text:"Plano de escrita"});
    expect(await (await a("sheet/assist",{model:"test",task:"edit",language:"en",address:"A6",formula:"",headers:{A:"Cost"},rowCount:6,instruction:"Sum costs"})).json()).toEqual({text:"=SUM(A2:A5)"});
    const exported = await a("docs/export", {format:"docx",blocks:libraryDraft.blocks});
    expect(exported.ok).toBe(true);
    expect(new Uint8Array(await exported.arrayBuffer()).slice(0,2)).toEqual(new Uint8Array([80,75]));
    expect((await a("docs", libraryDraft)).status).toBe(404);
    const library = await (await a("drive")).json() as any[];
    expect(library.find(i=>i.id===firstRevision.doc)).toMatchObject({parent:folder.id, project, kind:"doc"});
    await a("chats/" + libraryDraft.chat, undefined, "DELETE");
    await a("drive", {action:"delete", ids:[folder.id]});
    const chat = crypto.randomUUID();
    expect(
      (await b("chats", { id: chat, project, temporary: false })).status,
    ).toBe(404);
    await a("chats", { id: chat, project, temporary: false });
    const settings = {
      name: "Literatura",
      description: "Biblioteca pessoal",
      instructions: "Use sempre exemplos literários",
    };
    expect((await b("projects/" + project, settings)).status).toBe(404);
    expect((await b("projects/" + project, undefined, "DELETE")).status).toBe(
      404,
    );
    expect((await a("projects/" + project, settings)).ok).toBe(true);
    expect(
      (await b("chats/" + chat + "/project", { project: null })).status,
    ).toBe(404);
    const form = new FormData();
    form.append("chat", chat);
    form.append(
      "image",
      new Blob(
        [
          await sharp({
            create: { width: 2, height: 2, channels: 3, background: "red" },
          })
            .png()
            .toBuffer(),
        ],
        { type: "image/png" },
      ),
      "a.png",
    );
    const imported = new FormData();
    imported.append("chat", chat);
    imported.append("file", form.get("image") as File);
    const photo = (await (await a("drive/upload", imported)).json()) as any;
    const publication = (await (
      await a("sharing/" + photo.id, { publish: true })
    ).json()) as any;
    const photoUrl = new URL(publication.path, host);
    const imageResponse = await fetch(photoUrl);
    expect(imageResponse.headers.get("content-type")).toContain("image/png");
    expect(
      (await sharp(await imageResponse.arrayBuffer()).metadata()).width,
    ).toBe(2);
    expect((await a("drive", { action: "delete", ids: [photo.id] })).ok).toBe(
      true,
    );
    expect((await fetch(photoUrl)).status).toBe(404);
    const img = ((await (await a("upload", form)).json()) as any).id;
    expect((await a("image/" + img)).ok).toBe(true);
    expect((await b("image/" + img)).status).toBe(404);
    const send = (id: string, text: string) =>
      a("chat", { chat: id, text, model: "test" }).then((r) => r.text());
    expect((await manage("instance",{mcp:[{name:"catalog",url:mock.url.href+"mcp",tools:["lookup","change"]}]})).ok).toBe(true)
    const probe=(key:string)=>manage("mcp/discover",{name:"catalog",url:mock.url.href+"mcp",tools:[],key})
    expect((await probe("Bearer retry")).ok).toBe(true)
    expect(initializationAttempts).toBe(2)
    const rejected=await probe("rejected")
    const diagnosis=await rejected.text()
    expect(diagnosis).toContain("MCP access denied")
    expect(diagnosis).not.toContain("private detail")
    expect(deniedAttempts).toBe(1)
    const catalogChat=crypto.randomUUID()
    await manage("chats",{id:catalogChat,temporary:false})
    const askCatalog=async(text:string)=>(await manage("chat",{chat:catalogChat,text,model:"test"})).text()
    expect(await askCatalog("find books in catalog")).toContain("Found record-4856")
    expect(await askCatalog("change books in catalog")).toContain("/mcp catalog/change")
    expect(calls).toEqual(["lookup:books"])
    expect((await manage("instance",{mcp:[{name:"Flux",url:mock.url.href+"mcp",tools:[]}]})).ok).toBe(true)
    expect(await (await manage("mcp/tools")).json()).toContain("Flux/lookup")
    const failedCall=await askCatalog('/mcp Flux/lookup {"tag":"unavailable"}')
    expect(failedCall).toContain('"method":"tools/call","http":503')
    expect(failedCall).not.toContain("private detail")
    expect((await manage("instance",{mcp:[{name:"Flux",url:mock.url.href+"mcp",tools:[],timeoutSeconds:1}]})).ok).toBe(true)
    const slowCall=await askCatalog('/mcp Flux/lookup {"tag":"slow"}')
    expect(slowCall).toContain('"timeout":true')
    const fluxChat=crypto.randomUUID()
    await manage("chats",{id:fluxChat,temporary:false})
    const flux=await manage("chat",{chat:fluxChat,text:"como estão as tarefas no flux",model:"test"})
    const fluxStream=await flux.text()
    expect(fluxStream).toContain("Found record-4856")
    expect(fluxStream).toContain('"method":"tools/call","http":200')
    expect(calls).toEqual(["lookup:books","lookup:undefined"])
    await askCatalog('/mcp Flux/lookup {"tag":"pages"}')
    const beforePages=(await (await manage("workspace")).json() as any).events
    const firstPage=beforePages.find((r:any)=>r.chat===catalogChat&&r.status==="data")
    expect(firstPage?.body).not.toContain("secret-next")
    const route="responses/"+firstPage.id+"/page"
    expect((await a(route,{})).status).toBe(404)
    expect((await manage(route,{filters:{tag:"override"}})).status).toBe(400)
    expect((await manage(route,{token:"bad"})).status).toBe(400)
    expect(await (await manage(route,{})).json()).toMatchObject({rows:[["second","open"]],total:2})
    const scoped=await (await manage(route,{filters:{status:"done"}})).json() as any
    expect(scoped.rows).toEqual([["first","done"]])
    expect(scoped.next).toBeTruthy()
    expect((await manage(route,{token:scoped.next})).status).toBe(400)
    expect(await (await manage(route,{filters:{status:"done"},token:scoped.next})).json()).toMatchObject({rows:[["second","done"]]})
    expect((await (await manage("workspace")).json() as any).events.length).toBe(beforePages.length)
    expect((await manage("instance",{mcp:[{name:"Flux",url:mock.url.href+"mcp",automatic:false,tools:[]}]})).ok).toBe(true)
    expect((await manage(route,{})).status).toBe(502)
    const emptyFlux=await manage("chat",{chat:fluxChat,text:"como estão as tarefas no flux",model:"test"})
    expect(await emptyFlux.text()).toContain("No accessible MCP tools")
    expect((await manage("instance",{mcp:[]})).ok).toBe(true)
    const deckChat=crypto.randomUUID();
    await a("chats",{id:deckChat,temporary:false});
    await send(deckChat,"Crie uma apresentação de slides");
    const deckItem=(await (await a("drive")).json() as any[]).find(i=>i.kind==="slides");
    expect(deckItem).toMatchObject({version:1,name:"Launch"});
    await send(deckChat,"Atualize a apresentação");
    const decks=await (await a("docs/"+deckItem.id)).json() as any[];
    expect(decks.length).toBe(2);
    const deck=JSON.parse(decks[0].blocks[0].content[0].text);
    expect(deck.theme).toBe("Forest");
    const shared=await (await a("sharing/"+deckItem.id,{publish:true,version:1})).json() as any;
    const snapshot=await (await fetch(new URL(shared.path,host))).text();
    expect(snapshot).toContain("Step 2");
    expect(snapshot).not.toContain("private note");
    const deckRoom="slides/"+deckItem.id+"/room";
    expect((await b(deckRoom,{action:"start",deck})).status).toBe(404);
    const invited=await (await a(deckRoom,{action:"start",deck})).json() as any;
    const joinDeck={token:invited.token,seq:1,deck:{...deck,theme:"Studio"}};
    expect(await (await b("slides/sync",joinDeck)).json()).toEqual({seq:2});
    expect(await (await a("slides/sync",{...joinDeck,deck})).json()).toMatchObject({seq:2,deck:{theme:"Studio"}});
    await a(deckRoom,{action:"stop"});
    expect((await b("slides/sync",joinDeck)).status).toBe(404);
    await checkLive(deckItem.id,"slides");
    await a("chats/"+deckChat,undefined,"DELETE");
    const boardChat=crypto.randomUUID();
    await a("chats",{id:boardChat,temporary:false});
    await send(boardChat,"Crie um quadro branco");
    const board=(await (await a("drive")).json() as any[]).find(i=>i.kind==="whiteboard");
    expect(board).toMatchObject({name:"Launch",version:1,preview:"First idea"});
    await send(boardChat,"Atualize o quadro branco");
    const history=await (await a("docs/"+board.id)).json() as any[];
    expect(history).toHaveLength(2);
    const scene=JSON.parse(history[0].blocks[0].content[0].text);
    const brief={board:scene,model:"test",doc:board.id,instruction:"Refine this",selected:["idea"]};
    const patch=await (await a("boards/assist",brief)).json() as any;
    expect(patch.nodes[0].text).toBe("Refined idea");
    expect((await b("boards/assist",{...brief,format:"document"})).status).toBe(404);
    for(const format of ["document","slides"]){
      const product=await (await a("boards/assist",{...brief,format})).json() as any;
      const [result]=await (await a("docs/"+product.doc)).json() as any[];
      expect(result.blocks[0].type).toBe(format==="document"?"heading":"codeBlock");
      if(format==="slides"){expect(result.blocks[0].props.language).toBe("forma-slides");expect(result.blocks[0].content[0].text).toContain("<one>")}
    }
    const boardRoom="boards/"+board.id+"/room";
    expect((await b(boardRoom,{action:"start",scene})).status).toBe(404);
    const {token}=await (await a(boardRoom,{action:"start",scene})).json() as any;
    const join={token,client:crypto.randomUUID(),seq:0,camera:{x:0,y:0,zoom:1}};
    expect(await (await b("boards/sync",join)).json()).toMatchObject({seq:1,scene});
    const changed={...scene,elements:[{...scene.elements[0],x:400}]};
    expect((await b("boards/sync",{...join,patch:changed,seq:1})).ok).toBe(true);
    const sync=await (await a("boards/sync",{...join,client:crypto.randomUUID()})).json() as any;
    expect(sync.scene.elements[0].x).toBe(400);
    expect(sync.others.length).toBe(1);
    await a(boardRoom,{action:"stop"});
    expect((await b("boards/sync",join)).status).toBe(404);
    const pub=await (await a("sharing/"+board.id,{publish:true,version:1})).json() as any;
    const htmlBoard=await (await fetch(new URL(pub.path,host))).text();
    expect(htmlBoard).toContain("First idea");
    expect(htmlBoard).not.toContain(token);
    await checkLive(board.id,"boards");
    await a("chats/"+boardChat,undefined,"DELETE");
    const taskChat=crypto.randomUUID();
    await a("chats",{id:taskChat,temporary:false});
    await send(taskChat,"Crie uma lista de tarefas");
    const tasks=(await (await a("drive")).json() as any[]).find(i=>i.kind==="todo");
    expect(tasks.preview).toContain("Review plans");
    const taskLink=await (await a("sharing/"+tasks.id,{publish:true,version:1})).json() as any;
    expect(await (await fetch(new URL(taskLink.path,host))).text()).toContain("Review plans");
    await checkLive(tasks.id,"todo");
    await a("chats/"+taskChat,undefined,"DELETE");
    const budgetChat=crypto.randomUUID();
    await a("chats",{id:budgetChat,temporary:false});
    await send(budgetChat,"Crie uma planilha de despesas");
    const sheet=(await (await a("drive")).json() as any[]).find(i=>i.kind==="sheet");
    expect(sheet).toMatchObject({name:"Expenses",version:1});
    expect(sheet.preview).toContain("=A2*0.1");
    expect(await (await b("docs/"+sheet.id)).json()).toEqual([]);
    await send(budgetChat,"Atualize a planilha de despesas");
    const revisions=await (await a("docs/"+sheet.id)).json() as any[];
    expect(revisions).toHaveLength(2);
    expect(revisions[0].blocks[0].props.language).toBe("forma-sheet");
    const published=await (await a("sharing/"+sheet.id,{publish:true,version:2})).json() as any;
    expect(await (await fetch(new URL(published.path,host))).text()).toContain("<td>10</td>");
    await checkLive(sheet.id,"sheet");
    await a("chats/"+budgetChat,undefined,"DELETE");
    await send(chat, "escreva");
    expect(await (await a("chats/" + chat + "/title")).json()).toEqual({
      title: "Plano de escrita",
    });
    expect((await b("chats/" + chat + "/title")).status).toBe(404);
    expect(system).toContain(settings.instructions);
    expect(system).toContain(settings.description);
    expect(effort).toBeUndefined();
    const work = async (client: typeof a) =>
      (await (await client("workspace")).json()) as any;
    const doc = (await work(a)).events.at(-1).doc;
    expect(doc).toBeTruthy();
    const [original] = (await (await a("docs/" + doc)).json()) as any;
    expect(original.blocks[0].type).toBe("heading");
    expect(original.blocks[0].props.level).toBe(2);
    expect(original.blocks[1].content[0].styles.bold).toBe(true);
    expect((await work(b)).events).toHaveLength(0);
    expect(await (await b("docs/" + doc)).json()).toEqual([]);
    const update = {
      doc,
      chat,
      base: 1,
      title: "Plano",
      blocks: [{ type: "paragraph", content: "Orquídea branca" }],
    };
    expect((await a("docs", update)).ok).toBe(true);
    expect((await a("docs", update)).status).toBe(409);
    expect((await b("docs", update)).status).toBe(404);
    expect((await b("chats/" + chat, undefined, "DELETE")).status).toBe(404);
    const next = crypto.randomUUID();
    await a("chats", { id: next, project, temporary: false });
    await (
      await a("chat", {
        chat: next,
        text: "Orquídea",
        model: "test",
        effort: "high",
      })
    ).text();
    expect(effort).toBe("high");
    expect(
      (
        await a("chat", {
          chat: next,
          text: "teste",
          model: "test",
          effort: "invalid",
        })
      ).status,
    ).toBe(422);
    const last = (await work(a)).events.at(-1);
    expect(last.summary).toContain("Verifiquei");
    expect(last.sources).toContain("branca");
    const db = new Database(dir + "/data/forma.sqlite");
    expect(
      db.query("select 1 from chunks where embedding is not null").get(),
    ).toBeTruthy();
    const semantic = (await (
      await a("history/search", { query: "unrelated-synonym" })
    ).json()) as any;
    expect(semantic.semantic).toBe(true);
    expect(
      semantic.hits.some((h: any) => h.id === chat && h.event && h.excerpt),
    ).toBe(true);
    expect(
      ((await (await b("history/search", { query: "escreva" })).json()) as any)
        .hits,
    ).toHaveLength(0);
    const attachment = new FormData();
    attachment.append("chat", chat);
    attachment.append(
      "file",
      new Blob(["início ".repeat(7000) + "Maracujá dourado"]),
      "livro.txt",
    );
    const uploaded = (await (await a("files", attachment)).json()) as any;
    expect(uploaded.id).toBeTruthy();
    expect((await a("files/" + uploaded.id)).status).toBe(404);
    await (
      await a("chat", {
        chat,
        files: [uploaded.id],
        model: "test",
        text: "Maracujá",
      })
    ).text();
    const excerpts = (await work(a)).events.at(-1).sources;
    expect(excerpts).toContain("Maracujá dourado");
    expect(excerpts).toContain("livro.txt");
    expect(context).toContain("Maracujá dourado");
    await (
      await a("chat", { chat, text: "Qual é o meu nome?", model: "test" })
    ).text();
    expect(context).not.toContain("Maracujá dourado");
    expect(JSON.parse((await work(a)).events.at(-1).sources || "[]")).toEqual(
      [],
    );
    expect((await b("files/" + uploaded.id)).status).toBe(404);
    expect((await work(b)).files).toHaveLength(0);
    expect((await a("files/" + uploaded.id)).ok).toBe(true);
    const shareFile = "sharing/" + uploaded.id;
    expect((await b(shareFile, { publish: true })).status).toBe(404);
    const pubFile = (await (
      await a(shareFile, { publish: true })
    ).json()) as any;
    const publicFile = await fetch(new URL(pubFile.path, host));
    expect(publicFile.headers.get("content-disposition")).toContain(
      "attachment",
    );
    expect(await publicFile.text()).toContain("Maracujá dourado");
    expect(
      ((await (await a("drive")).json()) as any[]).find(
        (i) => i.id === uploaded.id,
      ).published,
    ).toBeTruthy();
    await a(shareFile, { publish: false });
    expect((await fetch(new URL(pubFile.path, host))).status).toBe(404);
    await a("preferences", { model: "test", effort: "medium" });
    await send(chat, "teste");
    expect(effort).toBe("medium");
    const prefs = (await (
      await a("session", {
        fingerprint: "mesmo-navegador",
        legacy: [{ model: "test", effort: "low" }],
      })
    ).json()) as any;
    expect(prefs.efforts.test).toBe("medium");
    const other = (await (
      await b("session", { fingerprint: "mesmo-navegador" })
    ).json()) as any;
    expect(other.efforts.test).toBeUndefined();
    await a("preferences", { model: "test", effort: "auto" });
    await send(chat, "teste");
    expect(effort).toBeUndefined();
    const temp = crypto.randomUUID();
    await a("chats", { id: temp, temporary: true });
    const memory = async (client: typeof a) =>
      (await (await client("memory")).json()) as any;
    expect(await memory(a)).toEqual({ enabled: true, items: [] });
    expect(
      await send(chat, "Meu nome é Lívia. Prefiro respostas breves."),
    ).toContain("memoryUpdated");
    expect((await memory(a)).items).toHaveLength(2);
    await send(next, "Qual é o meu nome?");
    expect(system).toContain("Lívia");
    expect(system).toContain("Prefiro respostas breves");
    const rated = (await work(a)).events.at(-1);
    const recall=JSON.parse(rated.activity).tools.find((c:any)=>c.name==="memory_lookup");
    expect(recall.memories).toHaveLength(2);
    expect(recall.memories).toContainEqual(expect.objectContaining({id:(await memory(a)).items[0].id}));
    expect(JSON.stringify(recall)).not.toContain("Lívia");
    expect(JSON.stringify(recall)).not.toContain("Prefiro respostas breves");
    const ratingPath = "responses/" + rated.id + "/rating";
    expect((await b(ratingPath, { rating: -1 })).status).toBe(404);
    expect(
      (await a(ratingPath, { rating: -1, reason: "invalid" })).status,
    ).toBe(400);
    expect((await a(ratingPath, { rating: -1, reason: "long" })).ok).toBe(true);
    expect((await memory(a)).feedbackCount).toBe(1);
    await send(next, "Explique a fotossíntese");
    expect(system).toContain("Favor concise copy");
    await a(ratingPath, { rating: 1 });
    await send(next, "Teste Valor");
    expect((await work(a)).events.at(-1).sources).toContain(rated.id);
    await a(ratingPath, { rating: -1, reason: "incorrect" });
    await send(next, "Teste Valor");
    expect((await work(a)).events.at(-1).sources).not.toContain(rated.id);
    await send(temp, "Explique a fotossíntese");
    expect(system).not.toContain("Feedback preferences");
    await a("memory", { action: "toggle", enabled: false });
    await send(next, "Explique a fotossíntese");
    expect(system).not.toContain("Feedback preferences");
    await a("memory", { action: "toggle", enabled: true });
    await a(ratingPath, { rating: 0 });
    await send(next, "Explique a fotossíntese");
    expect(system).not.toContain("Feedback preferences");
    await a(ratingPath, { rating: -1, reason: "long" });
    await a("memory", { action: "resetFeedback" });
    expect((await memory(a)).feedbackCount).toBeUndefined();
    expect(
      (await work(a)).events.find((e: any) => e.id === rated.id).rating,
    ).toBe(-1);
    await send(next, "Prefiro respostas detalhadas.");
    await send(next, "Como você deve responder?");
    expect(system).not.toContain("respostas breves");
    expect(system).toContain("Prefiro respostas detalhadas");
    expect((await memory(b)).items).toHaveLength(0);
    const person = (await memory(a)).items.find((r: any) =>
      r.body.includes("Lívia"),
    );
    expect(
      (await b("memory", { action: "delete", id: person.id })).status,
    ).toBe(404);
    await send(temp, "Meu nome é Felipe. Gosto de músicas antigas.");
    const privateResults = (await (
      await a("history/search", { query: "Felipe" })
    ).json()) as any;
    expect(privateResults.hits.some((h: any) => h.id === temp)).toBe(false);
    expect(system).not.toContain("Lívia");
    expect(system).not.toContain(settings.instructions);
    expect(JSON.stringify(await memory(a))).not.toContain("Felipe");
    await send(chat, "Lembre que minha senha é privada.");
    expect((await memory(a)).items).toHaveLength(2);
    await a("memory", { action: "toggle", enabled: false });
    await send(next, "Meu nome é Marina.");
    expect(system).not.toContain("Personal memories");
    expect(JSON.stringify(await memory(a))).not.toContain("Marina");
    expect((await memory(a)).enabled).toBe(false);
    expect(inspected.join(" ")).not.toMatch(/Felipe|senha|Marina/);
    expect((await memory(b)).enabled).toBe(true);
    await a("memory", { action: "toggle", enabled: true });
    await a("memory", {
      action: "save",
      id: person.id,
      body: "Meu nome é Clara",
    });
    await send(next, "Olá");
    expect(system).toContain("Clara");
    expect(
      await send(
        next,
        "Sobre o ambiente, no meu dia a dia só uso Neovim. Que plugins instalar?",
      ),
    ).toContain("memoryUpdated");
    await send(chat, "Quais plugins recomenda?");
    expect(system).toContain("no meu dia a dia só uso Neovim");
    await send(next, "Mudei de ferramenta, agora meu editor padrão é Zed.");
    await send(next, "Não guarde isso, no meu dia a dia só uso Neovim.");
    expect(inspected.join(" ")).not.toContain("Não guarde");
    const learned = await memory(a);
    expect(learned.items).toHaveLength(3);
    expect(JSON.stringify(learned)).not.toMatch(/Neovim|astronauta/);
    expect(JSON.stringify(learned)).toContain("Zed");
    const delayed = send(next, "delayed: no meu dia a dia só uso Neovim.");
    await started.promise;
    await a("memory", { action: "clear" });
    release.resolve();
    expect(await delayed).not.toContain("memoryUpdated");
    expect((await memory(a)).items).toHaveLength(0);
    expect((await work(a)).chats.some((c: any) => c.id === temp)).toBe(false);
    expect((await work(a)).events.some((e: any) => e.chat === temp)).toBe(
      false,
    );
    expect((await a("chats/" + temp + "/project", { project })).status).toBe(
      404,
    );
    expect((await a("chats/" + chat + "/project", { project: null })).ok).toBe(
      true,
    );
    await send(chat, "teste");
    expect(system).not.toContain(settings.instructions);
    expect((await a("chats/" + chat + "/project", { project })).ok).toBe(true);
    expect(
      (await b("memory", { action: "style", project, body: "wrong owner" }))
        .status,
    ).toBe(404);
    await a("memory", { action: "style", body: "Global tone" });
    await a("memory", { action: "style", project, body: "Project tone" });
    await send(next, "Mais curto");
    await send(next, "Mais curto");
    await send(next, "Teste");
    expect(system).toContain("Project tone");
    expect(system).toContain("Prefer concise answers");
    await a("chats/" + chat + "/project", { project: null });
    await send(chat, "Teste");
    expect(system).toContain("Global tone");
    await send(chat, "Estou aprendendo japonês");
    expect(await (await a("memory/suggestion")).text()).toContain("japonês");
    expect(await (await b("memory/suggestion")).text()).not.toContain(
      "japonês",
    );
    await a("memory", { action: "suggestions", enabled: false });
    expect(await (await a("memory/suggestion")).json()).toEqual({});
    await a("memory", { action: "suggestions", enabled: true });
    expect(system).not.toContain("Project tone");
    expect(system).not.toContain("Prefer concise answers");
    await send(chat, "Meu nome é Alice");
    await send(chat, "Na verdade, meu nome é Joana");
    await send(chat, "Qual é o meu nome?");
    expect(system).not.toContain("Alice");
    expect(system).toContain("Joana");
    db.run("update memories set updated=0 where slot='name'");
    await send(chat, "Qual é o meu nome?");
    expect(system).not.toContain("Joana");
    expect(
      (await memory(a)).items.find((i: any) => i.kind === "name").stale,
    ).toBe(true);
    await a("chats/" + chat + "/project", { project });
    expect((await a("projects/" + project, undefined, "DELETE")).ok).toBe(true);
    expect(JSON.stringify(await memory(a))).not.toContain("Project tone");
    expect(
      (await work(a)).chats.find((c: any) => c.id === chat).project,
    ).toBeNull();
    expect((await a("files/" + uploaded.id)).ok).toBe(true);
    expect(db.query("select 1 from chunks where chat=?").get(temp)).toBeNull();
    const draft = (await (
      await a("persona-assist", {
        action: "design",
        model: "test",
        instruction: "A botanist",
        draft: { name: "", identity: "", mode: "expert" },
      })
    ).json()) as any;
    expect(draft.name).toBe("Mira");
    expect(
      await (
        await a("persona-assist", {
          action: "test",
          model: "test",
          instruction: "Tell me about roses",
          draft,
        })
      ).json(),
    ).toEqual({ answer: "Plano de escrita" });
    expect((await work(a)).personas).toHaveLength(0);
    await send(chat, "Crie uma persona chamada Ada");
    expect(imageChoice).toBe("save_persona");
    const workspace = await work(a);
    const created = workspace.personas.find((p: any) => p.name === "Ada");
    expect(created).toBeTruthy();
    expect(JSON.parse(workspace.events.at(-1).body).id).toBe(created.id);
    expect((await work(b)).personas).toHaveLength(0);
    await send(chat, "Atualize a persona com uma nova metodologia");
    expect((await work(a)).personas[0].version).toBe(2);
    const guest = (await (
      await a("personas", {
        base: 0,
        profile: {
          name: "Ari",
          mode: "character",
          identity: "Astronomer",
          behavior: "",
          example: "",
          greeting: "",
        },
      })
    ).json()) as any;
    const room = (await (
      await a("personas/" + created.id + "/chat", {
        version: 2,
        options: {
          members: [{ id: guest.id, version: 1 }],
          turns: 2,
          order: "debate",
          remember: false,
        },
      })
    ).json()) as any;
    await send(room.id, "Discuss lunar motion");
    const replies = (await work(a)).events.filter(
      (r: any) => r.chat === room.id && r.role === "assistant",
    );
    expect(replies.map((r: any) => r.speaker)).toEqual(["Ada", "Ari"]);
    expect((await b("personas/" + created.id + "/photo/2")).status).toBe(404);
    expect((await a("personas/" + created.id + "/photo/2")).ok).toBe(true);
    expect(
      (
        await a("personas/" + created.id + "/chat", {
          version: 1,
          options: { members: [], turns: 100 },
        })
      ).status,
    ).toBe(400);
    const solo = async (remember: boolean) =>
      (
        (await (
          await a("personas/" + guest.id + "/chat", {
            version: 1,
            options: { remember },
          })
        ).json()) as any
      ).id;
    const notesUrl = "personas/" + guest.id + "/notes?mode=character";
    expect(await (await a(notesUrl)).json()).toEqual([]);
    await send(await solo(true), "Our expedition arrived at the Moon");
    for (let i = 0; i < 40; i++) {
      if (((await (await a(notesUrl)).json()) as any[]).length) break;
      await Bun.sleep(50);
    }
    expect(((await (await a(notesUrl)).json()) as any[])[0].body).toBe(
      "Plano de escrita",
    );
    await send(await solo(true), "What happened?");
    expect(system).toContain("Plano de escrita");
    await send(await solo(false), "What happened?");
    expect(system).not.toContain("Plano de escrita");
    expect(await (await b(notesUrl)).json()).toEqual([]);
    db.run("update chats set expires=0 where id=?", [temp]);
    expect((await work(a)).events.some((r: any) => r.chat === temp)).toBe(
      false,
    );
    await (await a("chat", {chat,text:"Crie uma música instrumental",model:"test"})).text();
    expect(imageChoice).toBe("generate_music");
    expect((await a("agent-preferences",{mode:"collaborative"})).ok).toBe(true);
    const guided=crypto.randomUUID();
    await a("chats",{id:guided,temporary:false});
    await (await a("chat",{chat:guided,text:"Crie uma música instrumental",model:"test"})).text();
    const question=(await work(a)).events.find((e:any)=>e.chat===guided&&e.status==="choices");
    expect(question).toBeTruthy();
    const path="questions/"+question.id;
    expect((await b(path)).status).toBe(404);
    const answers={tone:["Soft"]};
    expect((await a(path,answers)).ok).toBe(true);
    expect((await (await a(path)).json() as any).draft).toEqual(answers);
    const decision=JSON.stringify({id:question.id,answers,scope:"chat"});
    await (await a("chat",{chat:guided,text:"Mood? — Soft",model:"test",decision})).text();
    expect(imageChoice).toBe("generate_music");
    expect((await work(a)).events.some((e:any)=>e.chat===guided&&e.music)).toBe(true);
    expect((await (await a(path)).json() as any).summary).toBe("Mood? — Soft");
    for (const scope of ["always","once"]) {
      const updated=JSON.stringify({id:question.id,answers:{tone:["Bright"]},scope});
      const response=await a("chat",{chat:guided,text:"Mood? — Bright",model:"test",decision:updated});
      expect(response.ok).toBe(true);
      await response.text();
      const stored=db.query("select body from memories where slot=?").get("correction::choice-"+question.id);
      expect(stored).toEqual(scope==="always"?{body:"Mood? — Bright"}:null);
    }
    const ephemeral=crypto.randomUUID();
    await a("chats",{id:ephemeral,temporary:true});
    await (await a("chat",{chat:ephemeral,text:"Forest",model:"test",creation:{aspectRatio:"1:1",style:"auto"}})).text();
    const ephemeralQuestion=db.query("select id from events where chat=? and status='choices'").get(ephemeral) as any;
    expect((await (await a("questions/"+ephemeralQuestion.id)).json() as any).canLearn).toBe(false);
    expect((await a("chat",{chat:ephemeral,text:"Soft",model:"test",decision:JSON.stringify({id:ephemeralQuestion.id,answers,scope:"always"})})).status).toBe(400);
    await a("agent-preferences",{mode:"balanced"});
    const songChat=await solo(false);
    await (await a("chat",{chat:songChat,text:"Crie um rap com rimas sobre um gato",model:"test"})).text();
    const song=(await work(a)).events.find((e:any)=>e.chat===songChat&&e.music);
    expect((await (await a("music?id="+song.music)).json() as any[])[0].lyrics).toContain("gato fugiu");
    const musicEvent=(await work(a)).events.find((e:any)=>e.chat===chat&&e.music);
    expect(musicEvent?.music).toBeTruthy();
    expect((await (await a("music?id="+musicEvent.music)).json() as any[])[0].id).toBe(musicEvent.music);
    await (
      await a("chat", {
        chat,
        text: "floresta",
        model: "test",
        creation: { aspectRatio: "9:16", style: "watercolor" },
      })
    ).text();
    expect(imageChoice).toBe("generate_image");
    const job = db
      .query<any, string>(
        "select task from events where chat=? and task is not null order by rowid desc limit 1",
      )
      .get(chat);
    expect(JSON.parse(job.task)).toMatchObject({
      op: "generate_image",
      aspectRatio: "9:16",
      prompt: expect.stringContaining("watercolor"),
    });
    for (const mask of [undefined, img]) {
      await (
        await a("chat", {
          chat,
          model: "test",
          image: img,
          mask,
          editImage: true,
          text: "Mais luz",
        })
      ).text();
      expect(imageChoice).toBe(mask ? "inpaint_image" : "edit_image");
      const latest = db
        .query<any, string>(
          "select task from events where chat=? and task is not null order by rowid desc limit 1",
        )
        .get(chat);
      const task = JSON.parse(latest.task);
      expect(task.op).toBe(imageChoice);
      expect(task.imageId).toBe(img);
      expect(task.maskId).toBe(mask);
    }
    const edit = { chat, image: img, instruction: "Remover o círculo" };
    expect((await b("image-edits", edit)).status).toBe(404);
    expect(
      (await a("image-edits", { ...edit, mask: crypto.randomUUID() })).status,
    ).toBe(404);
    expect((await a("image-edits", { ...edit, instruction: " " })).status).toBe(
      400,
    );
    const direct = (await (await a("image-edits", edit)).json()) as any;
    const full = db
      .query<any, string>("select task,parent from events where id=?")
      .get(direct.id);
    expect(full.parent).toBe(img);
    expect(JSON.parse(full.task)).toMatchObject({
      op: "edit_image",
      prompt: edit.instruction,
      imageId: img,
    });
    await a("chats/" + chat, undefined, "DELETE");
    expect((await a("image/" + img)).status).toBe(404);
    expect((await a("files/" + uploaded.id)).status).toBe(404);
    expect(await (await a("docs/" + doc)).json()).toEqual([]);
    await Bun.sleep(10200);
    expect(db.query("select 1 from events where chat=?").get(temp)).toBeNull();
    db.close();
  } finally {
    server.kill();
    await server.exited;
    mock.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
}, 35000);
