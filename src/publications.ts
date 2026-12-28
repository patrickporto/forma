import {readTodo} from "./todo";
import {deckPage} from "./deck-room";
import {readDeck} from "./deck";
import {boardPage} from "./board-room";
import {readBoard} from "./whiteboard";
import {readSheet} from "./sheet";
import {calculate} from "./sheet-calc";
import { projectHTML, revisionSource } from "./project-build";
import { readProject } from "./web-project";
import { tr } from "./i18n";
import { randomBytes } from "node:crypto";
import { db, one, all } from "./store";
import { file } from "./images";
import { download } from "./files";
import { publicDocument } from "./blocks";

export const publicOrigin = process.env.PUBLIC_URL
  ? new URL(process.env.PUBLIC_URL).origin
  : undefined;
db.exec(`
create table if not exists publications(
 artifact text primary key, chat text not null, token text unique not null,
 revision text, kind text not null, published integer not null);
create table if not exists site_domains(host text primary key,artifact text unique not null);
create table if not exists deployments(artifact text not null,revision text not null,created integer not null);
create index if not exists deployment_artifact on deployments(artifact);
create table if not exists site_builds(revision text primary key,html text not null);
create trigger if not exists clear_site_domain after delete on publications begin delete from site_domains where artifact=old.artifact; end;
create trigger if not exists clear_site_build after delete on revisions begin delete from site_builds where revision=old.id; delete from deployments where revision=old.id; end;
create index if not exists publication_chat on publications(chat);
create trigger if not exists unpublish_chat after delete on chats begin delete from publications where chat=old.id; end;
create trigger if not exists unpublish_revision after delete on revisions begin delete from publications where revision=old.id; end;
create trigger if not exists unpublish_image after delete on assets begin delete from publications where artifact=old.id; end;
create trigger if not exists unpublish_file after delete on uploads begin delete from publications where artifact=old.id; end;
`);
const missing = () =>
  new Response(tr("Publication unavailable."), {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
function find(owner: string, id: string) {
  return one(
    `select a.* from (
 select doc id,chat,'doc' kind from revisions where doc=?
 union all select id,chat,'image' from assets where id=? and exists(select 1 from events e where e.image=assets.id and e.chat=assets.chat and e.status in ('done','artifact'))
 union all select id,chat,'file' from uploads where id=? and event is not null
 ) a join chats c on a.chat=c.id where c.owner=? and c.expires is null limit 1`,
    id,
    id,
    id,
    owner,
  );
}
const domains = [
  ...new Set(
    (process.env.SITE_DOMAINS || "")
      .toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(
        (s) =>
          /^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/.test(s) &&
          s !== (publicOrigin && new URL(publicOrigin).hostname),
      ),
  ),
];
export function domainPage(request: Request) {
  const host = new URL(request.url).hostname;
  if (!domains.includes(host)) return;
  const row = one(
    "select p.token from site_domains d join publications p on p.artifact=d.artifact where d.host=? and p.kind='html'",
    host,
  );
  return row && request.method === "GET" ? publishedPage(row.token) : missing();
}
export async function sharing(
  owner: string,
  id: string,
  update?: {
    publish: boolean;
    version?: number;
    domain?: string;
    rollback?: boolean;
  },
  admin = false,
) {
  const item = find(owner, id);
  if (!item) return missing();
  const versions = all(
    "select version,id,json_extract(blocks,'$[0].props.language') language from revisions where doc=? and chat=? order by version desc",
    id,
    item.chat,
  );
  const previous = () =>
    one(
      "select d.revision from deployments d join publications p on p.artifact=d.artifact where d.artifact=? and d.revision<>p.revision order by d.rowid desc limit 1",
      id,
    )?.revision;
  if (update?.publish) {
    const prior = one("select * from publications where artifact=?", id);
    const target = update.rollback ? previous() : undefined;
    const revision = versions.find((r) =>
      update.rollback ? r.id === target : r.version === update.version,
    );
    if (item.kind === "doc" && !revision)
      return new Response(tr("Choose a saved version."), { status: 400 });
    const kind = ["html", "htm"].includes(revision?.language)
      ? "html"
      : item.kind;
    const domain = update.domain;
    if (
      domain !== undefined &&
      (!admin || kind !== "html" || (domain && !domains.includes(domain)))
    )
      return new Response(tr("Access denied."), { status: 403 });
    let built: string | undefined;
    if (
      kind === "html" &&
      !one("select 1 from site_builds where revision=?", revision.id)
    ) {
      try {
        const source = revisionSource(
          one("select blocks from revisions where id=?", revision.id).blocks,
        );
        if (readProject(source)) built = await projectHTML(source);
      } catch (e) {
        return new Response((e as Error).message.slice(0, 600), {
          status: 422,
        });
      }
    }
    if (
      !find(owner, id) ||
      prior?.published !==
        one("select published from publications where artifact=?", id)
          ?.published
    )
      return new Response(tr("Outdated version. Reopen the document."), {
        status: 409,
      });
    if (
      domain &&
      one("select 1 from site_domains where host=? and artifact<>?", domain, id)
    )
      return new Response(tr("Domain already in use"), { status: 409 });
    db.transaction(() => {
      if (built)
        db.run("insert or ignore into site_builds values(?,?)", [
          revision.id,
          built,
        ]);
      if (
        prior?.revision &&
        !one("select 1 from deployments where artifact=?", id)
      )
        db.run("insert into deployments values(?,?,?)", [
          id,
          prior.revision,
          prior.published,
        ]);
      if (revision && prior?.revision !== revision.id)
        db.run("insert into deployments values(?,?,?)", [
          id,
          revision.id,
          Date.now(),
        ]);
      db.run(
        "insert into publications(artifact,chat,token,revision,kind,published) values(?,?,?,?,?,?) on conflict(artifact) do update set revision=excluded.revision,kind=excluded.kind,published=excluded.published",
        [
          id,
          item.chat,
          randomBytes(24).toString("base64url"),
          revision?.id ?? null,
          kind,
          Date.now(),
        ],
      );
      if (domain !== undefined || kind !== "html") {
        db.run("delete from site_domains where artifact=?", [id]);
        if (domain)
          db.run("insert into site_domains values(?,?)", [domain, id]);
      }
    })();
  } else if (update)
    db.run("delete from publications where artifact=? and chat=?", [
      id,
      item.chat,
    ]);
  const published = one(
    "select token,revision from publications where artifact=? and chat=?",
    id,
    item.chat,
  );
  return {
    publicOrigin,
    domains:
      admin && versions.some((r) => r.language === "html") ? domains : [],
    domain:
      one("select host from site_domains where artifact=?", id)?.host ?? "",
    rollback: versions.find((r) => r.id === previous())?.version,
    versions: versions.map((r) => r.version),
    path: published ? "/public/" + published.token : null,
    version:
      versions.find((r) => r.id === published?.revision)?.version ?? null,
  };
}
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function publishedPage(token: string) {
  const row = one(
    `select p.*,c.owner from publications p join chats c on c.id=p.chat where p.token=? and c.expires is null`,
    token,
  );
  if (!row) return missing();
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy":
      "sandbox; default-src 'none'; frame-ancestors 'none'",
  };
  if (row.kind === "file") {
    const res = download(row.artifact, row.owner);
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  }
  if (row.kind === "image")
    return new Response(Bun.file(file(row.artifact)), {
      headers: { ...headers, "Content-Type": "image/png" },
    });
  const rev = one(
    "select title,blocks from revisions where id=? and doc=? and chat=?",
    row.revision,
    row.artifact,
    row.chat,
  );
  if (!rev) return missing();
  const blocks = JSON.parse(rev.blocks);
  const deck=readDeck(blocks);
  if(deck)return deckPage(deck,rev.title);
  const board=readBoard(blocks);
  if(board)return boardPage(board);
  const todo=readTodo(blocks);
  const sheet=readSheet(blocks);
  const site = row.kind === "html";
  const content = site
    ? (one("select html from site_builds where revision=?", row.revision)
        ?.html ?? blocks[0].content.map((p: any) => p.text ?? "").join(""))
    : todo ? "<h1>"+escape(rev.title)+"</h1>"+todo.filter(t=>!t.section).map(s=>(s.ungrouped?"":"<h2>"+escape(s.title)+"</h2>")+todo.filter(t=>t.section===s.id).map(t=>"<p>"+(t.checkable===false?"":t.done?"☑ <s>":"☐ ")+escape(t.title)+(t.done?"</s>":"")+" <small>"+escape([...(t.properties??[]).map(p=>p.name+" · "+p.value),t.due,t.time,t.assignee,...t.labels].filter(Boolean).join(" · "))+"</small><br>"+escape(t.description)+t.checks.map(c=>"<br>　"+(c.done?"☑ ":"☐ ")+escape(c.text)).join("")+"</p>").join("")).join("") : sheet ? "<table>"+calculate(sheet).map(row=>"<tr>"+row.map(cell=>"<td>"+escape(cell)+"</td>").join("")+"</tr>").join("")+"</table>" : await publicDocument(blocks);
  const html = site
    ? content
    : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(rev.title)}</title><style>body{margin:6vh auto;max-width:720px;padding:0 20px;color:#252622;font:17px/1.65 system-ui;overflow-wrap:anywhere}pre{white-space:pre-wrap}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:7px}img{max-width:100%}</style><article>${content}</article>`;
  return new Response(html, {
    headers: {
      ...headers,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": site
        ? "sandbox allow-scripts; frame-ancestors 'none'; object-src 'none'; form-action 'none'"
        : "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; frame-ancestors 'none'",
    },
  });
}
