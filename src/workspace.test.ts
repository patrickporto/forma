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
  const mock = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const b = (await req.json()) as any;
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
      const generate = b.tool_choice?.function?.name;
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
                    generate === "save_persona"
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
                "<summary>Verifiquei os dados.</summary>\n|Teste|Valor|\n|---|---|\n|A|1|",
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
    const destination = {doc:firstRevision.doc,repo:"example/first-site"};
    expect((await b("web/repository",destination)).ok).toBe(false);
    expect((await a("web/repository",{...destination,repo:"../bad"})).ok).toBe(false);
    expect((await a("web/repository",destination)).ok).toBe(true);
    expect(await (await a("web/repository/"+destination.doc)).json()).toEqual({repo:destination.repo});
    expect(await (await b("web/repository/"+destination.doc)).json()).toEqual({repo:""});
    const completion=await a("web/assist",{task:"complete",model:"test",file:"src/App.tsx",prefix:"const x=",suffix:";",language:"en",context:"",instruction:"",selection:""});
    expect(await completion.json()).toEqual({text:"Plano de escrita"});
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
