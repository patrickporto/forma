import {readTodo} from "./todo";
import {readDeck} from "./deck";
import {readBoard} from "./whiteboard";
import {readSheet} from "./sheet";
import { localEmbeddings, localEncoder } from "./history-encoder";
import { initContext } from "./chat-context";
import { passages, terms, sourceExcerpt } from "./rag";
import { tr } from "./i18n";
import { v7 } from "uuid";
import { config, initConfig } from "./instance";
import { normalize, convertLegacy } from "./blocks";
import type { PartialBlock } from "@blocknote/core";
import { Database } from "bun:sqlite";
import { mkdirSync, rmSync } from "node:fs";
import * as vec from "sqlite-vec";
import { file } from "./images";
mkdirSync("data", { recursive: true });
export const db = new Database("data/forma.sqlite", { create: true });
vec.load(db);
initConfig(db);
export const all = (sql: string, ...args: any[]) =>
  db.query<any, any[]>(sql).all(...args);
export const one = (sql: string, ...args: any[]) => all(sql, ...args)[0];
export const uid = () => v7();
db.exec(`pragma journal_mode=WAL;
pragma secure_delete=ON;
create table if not exists events(id text primary key,chat text,role text,body text,image text,parent text,status text,task text);
create table if not exists jobs(event_id text primary key, remote_id text not null);
create table if not exists visitors(id text primary key,fingerprint text,secret text unique);
create table if not exists preferences(owner text not null,model text not null,value text not null,primary key(owner,model));
create index if not exists fingerprints on visitors(fingerprint);
create table if not exists personas(id text,owner text,version integer,data text not null,primary key(id,version));
create index if not exists persona_owner on personas(owner,id);
create table if not exists projects(id text primary key,owner text,name text);
create table if not exists chats(id text primary key,owner text,project text,expires integer);
create index if not exists owners on chats(owner);
create index if not exists threads on events(chat);
create table if not exists uploads(id text primary key,chat text not null,event text,name text not null,content text not null,original blob not null,created integer not null);
create index if not exists upload_events on uploads(chat,event);
create table if not exists assets(id text primary key,chat text,created integer);
create table if not exists revisions(id text primary key,doc text,chat text,title text,body text,version integer,event text unique,unique(doc,version));
create table if not exists revision_numbers(doc text primary key,chat text,highest integer);
create trigger if not exists reserve_revision after delete on revisions begin
insert into revision_numbers values(old.doc,old.chat,old.version) on conflict(doc) do update set highest=max(highest,old.version);
end;
create trigger if not exists clear_numbers after delete on chats begin delete from revision_numbers where chat=old.id; end;
create table if not exists document_notes(id text primary key,revision text not null,version integer,anchor text,quote text,kind text,content text,resolved integer);
create index if not exists document_note_revision on document_notes(revision);
create trigger if not exists clear_revision_notes after delete on revisions begin delete from document_notes where revision=old.id; end;
create index if not exists documents on revisions(chat,doc);
create table if not exists traces(event text primary key,chat text,summary text,sources text);
create table if not exists chunks(id integer primary key,chat text,source text,body text,model text,embedding blob);
create table if not exists response_ratings(event text primary key, rating integer not null);
create trigger if not exists remove_rating after delete on events begin delete from response_ratings where event=old.id; end;
create index if not exists chunk_scope on chunks(chat,source);
create virtual table if not exists search using fts5(body,tokenize='unicode61 remove_diacritics 2');
create trigger if not exists remove_chunk after delete on chunks begin delete from search where rowid=old.id; end;
create trigger if not exists add_chunk after insert on chunks begin insert into search(rowid,body) values(new.id,new.body); end;
`);
if (
  !all("pragma table_info(response_ratings)").some((c) => c.name === "reason")
)
  db.exec("alter table response_ratings add column reason text");
if (!all("pragma table_info(response_ratings)").some((c) => c.name === "learn"))
  db.exec(
    "alter table response_ratings add column learn integer not null default 0",
  );
if (!all("pragma table_info(traces)").some((c) => c.name === "activity"))
  db.exec("alter table traces add column activity text");
if (!all("pragma table_info(chats)").some((c) => c.name === "persona")) db.exec("alter table chats add column persona text");
if (!all("pragma table_info(chats)").some((c) => c.name === "title"))
  db.exec("alter table chats add column title text");
for (const column of ["description", "instructions"]) {
  if (!all("pragma table_info(projects)").some((c) => c.name === column))
    db.exec(
      `alter table projects add column ${column} text not null default ''`,
    );
}
if (!all("pragma table_info(revisions)").some((c) => c.name === "blocks"))
  db.exec("alter table revisions add column blocks text");
for (const row of all("select id,body from revisions where blocks is null")) {
  const blocks = await convertLegacy(row.body);
  db.run("update revisions set blocks=? where id=?", [
    JSON.stringify(blocks),
    row.id,
  ]);
}
export const ttl = Math.max(1, Number(process.env.TEMP_MINUTES) || 30) * 60000;
export const owned = (chat: string, owner: string) =>
  one(
    "select * from chats where id=? and owner=? and (expires is null or expires>?)",
    chat,
    owner,
    Date.now(),
  );
initContext(db);
export const available = (chat: string) =>
  one(
    "select * from chats where id=? and (expires is null or expires>?)",
    chat,
    Date.now(),
  );
export function remove(chat: string) {
  const files = all("select id from assets where chat=?", chat);
  db.transaction(() => {
    db.run(
      "delete from jobs where event_id in (select id from events where chat=?)",
      [chat],
    );
    for (const table of [
      "chunks",
      "uploads",
      "assets",
      "revisions",
      "traces",
      "events",
    ])
      db.run("delete from " + table + " where chat=?", [chat]);
    db.run("delete from chats where id=?", [chat]);
  })();
  for (const f of files) rmSync(file(f.id), { force: true });
}
export function revision(
  chat: string,
  doc: string,
  title: string,
  content: PartialBlock[],
  base: number,
  event: string,
  updateLiveDeck=false,
  liveSeq?: number,
) {
  const prev = one(
    "select version from revisions where chat=? and doc=? order by version desc limit 1",
    chat,
    doc,
  );
  if ((prev?.version ?? 0) !== base || !available(chat))
    throw Error(tr("Outdated version. Open the latest version."));
  const id = uid();
  const version = Math.max(base, one("select highest from revision_numbers where doc=?",doc)?.highest ?? 0) + 1;
  const { blocks, text } = normalize(content);
  const todo=readTodo(blocks as import("@blocknote/core").Block[]);
  const sheet=readSheet(blocks as import("@blocknote/core").Block[]);
  const board=readBoard(blocks as import("@blocknote/core").Block[]);
  const deck=readDeck(blocks as import("@blocknote/core").Block[]);
  const body=todo?todo.filter(t=>t.section).map(t=>(t.checkable===false?"":t.done?"☑ ":"☐ ")+t.title+(t.properties??[]).map(p=>" · "+p.name+" "+p.value).join("")).join("\n")+"\n"+todo.map(t=>[t.description,t.assignee,...t.labels,...t.checks.map(c=>c.text)].join(" ")).join("\n"):deck?deck.slides.flatMap(s=>s.items.map(i=>i.text)).filter(Boolean).join("\n"):board?board.elements.map(e=>e.text||e.name).filter(Boolean).join("\n"):sheet?sheet.map(row=>row.join("\t")).join("\n"):text;
  db.run(
    "insert into revisions(id,doc,chat,title,body,version,event,blocks) values(?,?,?,?,?,?,?,?)",
    [id, doc, chat, title, body, version, event, JSON.stringify(blocks)],
  );
  db.run("insert into events values(?,?,'assistant',?,null,null,'done',null)", [
    event,
    chat,
    title + " · v" + version,
  ]);
  db.run(
    "delete from chunks where chat=? and source in (select id from revisions where doc=?)",
    [chat, doc],
  );
  const draft=one("select 1 from sqlite_master where type='table' and name='live_drafts'") && one("select kind,seq from live_drafts where doc=?",doc);
  if(draft){
    const format=todo?"todo":deck?"slides":board?"boards":sheet?"sheet":blocks.length===1&&blocks[0].type==="codeBlock"&&["html","htm"].includes(String(blocks[0].props.language).toLowerCase())?"web":"document";
    if(format!==draft.kind)throw Error(tr("Invalid block format."));
    if((todo||sheet||format==="document") && liveSeq!==undefined){
      const next=JSON.stringify(todo??sheet??blocks);
      if(draft.seq!==liveSeq&&one("select content from live_drafts where doc=?",doc).content!==next)
        throw Error(tr("Outdated version. Open the latest version."));
      db.run("update live_drafts set content=?,seq=seq+1 where doc=? and content<>?",[next,doc,next]);
    }
  }
  if(deck && updateLiveDeck && one("select 1 from sqlite_master where type='table' and name='deck_rooms'"))
    db.run("update deck_rooms set content=?,seq=seq+1 where doc=?",[JSON.stringify(deck),doc]);
  if(board && (!draft||updateLiveDeck) && one("select 1 from sqlite_master where type='table' and name='board_rooms'"))
    db.run("update board_rooms set scene=?,seq=seq+1 where doc=?",[JSON.stringify(board),doc]);
  index(chat, id, body, title);
  return { id, doc, version };
}
function vectorModel() {
  return ["hybrid", "vector"].includes(config.search)
    ? config.embeddingModel
    : "";
}
function historyModel() {
  return vectorModel() || (config.search === "text" ? localEncoder : "");
}
async function embed(texts: string[], signal?: AbortSignal) {
  const embeddingModel = vectorModel();
  if (!embeddingModel) return [];
  const res = await fetch(
    (config.embeddingUrl || config.llmUrl) + "/embeddings",
    {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization:
          "Bearer " +
          (config.embeddingKey ||
            (!config.embeddingUrl || config.embeddingUrl === config.llmUrl
              ? config.llmKey
              : "") ||
            "local"),
      },
      body: JSON.stringify({ model: embeddingModel, input: texts }),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000),
    },
  );
  if (!res.ok) throw Error(tr("Embeddings unavailable"));
  const rows = ((await res.json()) as any).data;
  if (!Array.isArray(rows) || rows.length !== texts.length)
    throw Error(tr("Embeddings unavailable"));
  return rows
    .sort((a: any, b: any) => a.index - b.index)
    .map((r: any, i: number) => {
      if (
        (r.index != null && r.index !== i) ||
        !Array.isArray(r.embedding) ||
        !r.embedding.length ||
        r.embedding.length !== rows[0].embedding.length ||
        !r.embedding.every(Number.isFinite)
      )
        throw Error(tr("Embeddings unavailable"));
      return Buffer.from(new Float32Array(r.embedding).buffer);
    }) as Buffer[];
}
export function index(chat: string, source: string, text: string, title = "") {
  const c = available(chat);
  if (!c || c.expires) return;
  const insert = db.query("insert into chunks(chat,source,body) values(?,?,?)");
  db.transaction(() => {
    for (const body of new Set(passages(text, title)))
      insert.run(chat, source, body);
  })();
  if (historyModel())
    void backfill().catch(() =>
      console.warn(tr("Vector indexing unavailable. FTS5 active.")),
    );
}
export async function retrieve(
  chat: string,
  text: string,
  currentEvent = "",
  weights = new Map<string, number>(),
) {
  const c = available(chat);
  if (!c || c.expires || config.search === "off") return [];
  const embeddingModel = vectorModel();
  const scope =
    " join chats c on c.id=k.chat where c.owner=? and c.expires is null and (c.id=? or (c.project=? and c.persona is null)) and k.source<>?";
  const args = [c.owner, chat, c.persona ? null : c.project, currentEvent];
  const words = terms(text).filter(
    (w) =>
      !/^(?:é|e|eu|meu|minha|meus|minhas|você|voce|seu|sua|isso|esse|essa|tem|foi|está|my|you|your|me|it|can|please|was|about|i)$/i.test(
        w,
      ),
  );
  let semantic: any[] = [];
  if (embeddingModel)
    try {
      const [q] = await embed([text]);
      semantic = all(
        "select k.id,k.body,k.source,vec_distance_cosine(k.embedding,?) as d from chunks k" +
          scope +
          " and k.model=? and length(k.embedding)=? order by d limit 40",
        q,
        ...args,
        embeddingModel,
        q.length,
      );
    } catch {
      console.warn(tr("Vector search unavailable. FTS5 active."));
    }
  const lexical =
    words.length && (config.search !== "vector" || !semantic.length)
      ? all(
          "select k.id,k.source,k.body from search join chunks k on k.id=search.rowid" +
            scope +
            " and search match ? order by rank limit 40",
          ...args,
          words.map((w) => JSON.stringify(w)).join(" OR "),
        )
      : [];
  const ranks = new Map<number, any>();
  for (const list of [
    lexical,
    semantic.filter((r) => Number.isFinite(r.d) && r.d <= 0.65),
  ])
    list.forEach((r, i) =>
      ranks.set(r.id, {
        id: r.id,
        body: r.body,
        source: r.source,
        score: (ranks.get(r.id)?.score || 0) + 1 / (60 + i),
      }),
    );
  return [...ranks.values()]
    .filter((r) => weights.get(r.source) !== 0)
    .map((r) => ({ ...r, score: r.score * (weights.get(r.source) ?? 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, config.limit);
}
let indexing: Promise<void> | undefined;
let pending = false;
export function backfill() {
  pending = true;
  if (!indexing)
    indexing = Promise.resolve().then(async () => {
      try {
        while (pending) {
          pending = false;
          await processQueue();
        }
      } finally {
        indexing = undefined;
      }
    });
  return indexing;
}
async function processQueue() {
  const embeddingModel = historyModel(),
    snapshot = config;
  if (!embeddingModel) return;
  let cursor = 0;
  while (snapshot === config) {
    const batch = all(
      "select id,source,body from chunks where id>? and (embedding is null or model is not ?) " +
        (vectorModel()
          ? ""
          : "and exists(select 1 from events e where e.chat=chunks.chat and e.id=chunks.source) ") +
        "order by id limit 16",
      cursor,
      embeddingModel,
    );
    if (!batch.length) return;
    const vectors = await (vectorModel() ? embed : localEmbeddings)(
      batch.map((r) => r.body),
    );
    if (snapshot !== config) return;
    vectors.forEach((v, i) =>
      db.run(
        "update chunks set embedding=?,model=? where id=? and source=? and body=?",
        [v, embeddingModel, batch[i].id, batch[i].source, batch[i].body],
      ),
    );
    cursor = batch.at(-1).id;
  }
}

// History search has its own owner-wide scope. RAG remains scoped to the current project.
export async function searchHistory(
  owner: string,
  query: string,
  signal: AbortSignal,
) {
  const model = historyModel();
  const q = query.trim();
  if (!q || config.search === "off") return { semantic: false, hits: [] };
  let vector: Buffer | undefined;
  if (model) {
    try {
      if (vectorModel()) [vector] = await embed([q], signal);
      else [vector] = await localEmbeddings([q]);
    } catch {
      /* Keep lexical results available when the encoder is offline. */
    }
  }
  if (signal.aborted || model !== historyModel())
    return { semantic: false, hits: [] };
  const scope = ` join events e on e.id=k.source and e.chat=k.chat join chats c on c.id=e.chat
 where c.owner=? and c.expires is null and e.status in ('done','choices','ui','data')`;
  const fields = "k.id,k.body,k.chat,k.source";
  const words = terms(q);
  const lexical = words.length
    ? all(
        "select " +
          fields +
          " from search join chunks k on k.id=search.rowid" +
          scope +
          " and search match ? order by rank limit 80",
        owner,
        words.map((w) => JSON.stringify(w)).join(" OR "),
      )
    : [];
  const semantic = vector
    ? all(
        "select " +
          fields +
          ",vec_distance_cosine(k.embedding,?) d from chunks k" +
          scope +
          " and k.model=? and length(k.embedding)=? and d<=0.62 order by d limit 80",
        vector,
        owner,
        model,
        vector.length,
      )
    : [];
  const matches = new Map<
    number,
    {
      id: string;
      event: string;
      excerpt: string;
      score: number;
      semantic: boolean;
    }
  >();
  for (const list of [lexical, semantic])
    list.forEach((row, i) => {
      const prior = matches.get(row.id);
      const exact = row.body.toLowerCase().includes(q.toLowerCase());
      matches.set(row.id, {
        id: row.chat,
        event: row.source,
        excerpt: sourceExcerpt(row.body, q),
        semantic: list === semantic,
        score: (prior?.score ?? 0) + 1 / (12 + i) + (exact ? 0.15 : 0),
      });
    });
  const seen = new Set<string>();
  const hits = [...matches.values()]
    .sort((a, b) => b.score - a.score)
    .filter((hit) => {
      if (seen.has(hit.id)) return false;
      seen.add(hit.id);
      return true;
    })
    .slice(0, 25);
  return { semantic: !!vector, hits };
}
