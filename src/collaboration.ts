import {readTodo,todoSchema} from "./todo";
import { z } from "zod";
import { db, one, all } from "./store";
import { normalize } from "./blocks";
import { boardSchema, readBoard } from "./whiteboard";
import { deckSchema, readDeck } from "./deck";
import { readSheet, sheetRows } from "./sheet";
import { boardPage, syncBoard } from "./board-room";
import { deckPage, syncDeck } from "./deck-room";

db.exec(`
CREATE TABLE IF NOT EXISTS live_drafts(doc TEXT PRIMARY KEY, kind TEXT NOT NULL,content TEXT NOT NULL,seq INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS live_links(token TEXT PRIMARY KEY,doc TEXT NOT NULL,audience TEXT NOT NULL,permission TEXT NOT NULL,expires INTEGER, UNIQUE(doc,audience,permission));
CREATE TRIGGER IF NOT EXISTS live_cleanup AFTER DELETE ON revisions WHEN NOT EXISTS (SELECT 1 FROM revisions WHERE doc=old.doc)
BEGIN DELETE FROM live_links WHERE doc=old.doc; DELETE FROM live_drafts WHERE doc=old.doc; END;
`);
const error = (status = 404) => new Response(null, { status });
const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("create"),
    audience: z.enum(["anyone", "members"]),
    permission: z.enum(["view", "edit"]),
    initial: z.any().optional(),
    days: z.union([z.literal(0), z.literal(1), z.literal(7), z.literal(30)]),
  }),
  z.object({ action: z.literal("revoke"), token: z.string().uuid() }),
]);
function latest(doc: string, includeBlocks = false) {
  return one(
    "select r.title," +
      (includeBlocks ? "r.blocks," : "") +
      "r.version,c.owner from revisions r join chats c on c.id=r.chat where r.doc=? and c.expires is null order by version desc limit 1",
    doc,
  );
}
function kindOf(blocks: any[]) {
  const lang =
    blocks.length === 1 && blocks[0]?.type === "codeBlock"
      ? blocks[0].props.language.toLowerCase()
      : "";
  return lang==="forma-todo"?"todo":lang === "forma-slides"
    ? "slides"
    : lang === "forma-whiteboard"
      ? "boards"
      : lang === "forma-sheet"
        ? "sheet"
        : ["html", "htm"].includes(lang) || lang.startsWith("forma-")
          ? null
          : "document";
}
export function links(
  owner: string,
  doc: string,
  body: unknown,
  guests: boolean,
) {
  const row = latest(doc, true);
  if (!row || row.owner !== owner) return error();
  const blocks = JSON.parse(row.blocks),
    kind = kindOf(blocks);
  if (!kind) return error();
  const input = action.safeParse(body);
  if (!input.success) return error(422);
  const a = input.data;
  // Register legacy invites so that they can be revoked in the same panel.
  if (
    (kind === "slides" || kind === "boards") &&
    !one("select 1 from live_drafts where doc=?", doc)
  ) {
    const table = kind === "slides" ? "deck_rooms" : "board_rooms";
    const legacy = one("select token from " + table + " where doc=?", doc);
    if (legacy)
      db.transaction(() => {
        db.run("insert into live_drafts values(?,?,?,1)", [doc, kind, "null"]);
        db.run("insert into live_links values(?,?,?, ?,null)", [
          legacy.token,
          doc,
          "anyone",
          "edit",
        ]);
        db.run("update " + table + " set token=? where doc=?", [
          crypto.randomUUID(),
          doc,
        ]);
      })();
  }
  db.run("delete from live_links where doc=? and expires<=?", [
    doc,
    Date.now(),
  ]);
  if (a.action === "create") {
    if (!guests && a.audience === "anyone") return error(403);
    let data =
      readDeck(blocks) ?? readBoard(blocks) ?? readTodo(blocks)??readSheet(blocks) ?? blocks;
    if (a.initial && kind === "slides") data = deckSchema.parse(a.initial);
    if (a.initial && kind === "boards") data = boardSchema.parse(a.initial);
    db.transaction(() => {
      db.run("insert or ignore into live_drafts values(?,?,?,1)", [
        doc,
        kind,
        kind==="todo"||kind === "sheet" || kind === "document" ? JSON.stringify(data) : "null",
      ]);
      if (kind === "slides" || kind === "boards") {
        const table = kind === "slides" ? "deck_rooms" : "board_rooms";
        // Retire pre-permission bearer links when switching to managed sharing.
        if (!one("select 1 from live_links where doc=?", doc))
          db.run("update " + table + " set token=? where doc=?", [
            crypto.randomUUID(),
            doc,
          ]);
        db.run("insert or ignore into " + table + " values(?,?,?,1)", [
          doc,
          crypto.randomUUID(),
          JSON.stringify(data),
        ]);
      }
      db.run("insert or ignore into live_links values(?,?,?,?,?)", [
        crypto.randomUUID(),
        doc,
        a.audience,
        a.permission,
        a.days ? Date.now() + 86400000 * a.days : null,
      ]);
    })();
  }
  if (a.action === "revoke")
    db.run("delete from live_links where doc=? and token=?", [doc, a.token]);
  return {
    kind,
    guests,
    links: all(
      "select token,audience,permission,expires from live_links where doc=? order by rowid",
      doc,
    ),
  };
}
type Access = { owner?: string; member: boolean; guests: boolean };
function authorize(token: string, access: Access) {
  const link = one(
    "select * from live_links where token=? and (expires is null or expires>?)",
    token,
    Date.now(),
  );
  if (!link) return error();
  if (!access.member && (link.audience === "members" || !access.guests))
    return error(401);
  return link;
}
export function canvasSync(
  kind: "slides" | "boards",
  body: unknown,
  access: Access,
) {
  const input = z
    .object({ token: z.string().uuid() })
    .passthrough()
    .safeParse(body);
  if (!input.success) return error(422);
  const data = input.data;
  const table = kind === "slides" ? "deck_rooms" : "board_rooms";
  const internal = one(
    "select doc from " + table + " where token=?",
    data.token,
  );
  if (internal) {
    const row = latest(internal.doc);
    if (
      !row ||
      (row.owner !== access.owner &&
        (one("select 1 from live_drafts where doc=?", internal.doc) ||
          (!access.member && !access.guests)))
    )
      return error();
  } else {
    const link = authorize(data.token, access);
    if (link instanceof Response) return link;
    if (link.permission !== "edit") return error(403);
    const room = one("select token from " + table + " where doc=?", link.doc);
    if (!room || !latest(link.doc)) return error();
    data.token = room.token;
  }
  return kind === "slides" ? syncDeck(data) : syncBoard(data);
}
const request = z.object({
  version: z.number().int().optional(),
  doc: z.string().uuid().optional(),
  token: z.string().uuid().optional(),
  seq: z.number().int().nonnegative(),
  client: z.string().uuid(),
  content: z.array(z.any()).optional(),
});
const peers = new Map<string, Map<string, number>>();
export async function live(body: unknown, access: Access) {
  const parsed = request.safeParse(body);
  if (!parsed.success) return error(422);
  const { token, seq, client, content } = parsed.data;
  const link = token ? authorize(token, access) : undefined;
  if (link instanceof Response) return link;
  const doc = link?.doc ?? parsed.data.doc;
  if (!doc) return error();
  const row = latest(doc);
  if (!row || (!link && (!access.owner || row.owner !== access.owner)))
    return error();
  if (
    !token &&
    parsed.data.version !== undefined &&
    parsed.data.version !== row.version
  )
    return error(409);
  const room = one("select kind,seq from live_drafts where doc=?", doc);
  if (!room) return error();
  const permission = link?.permission ?? "edit",
    kind = room.kind;
  if (content && permission !== "edit") return error(403);
  const now = Date.now();
  for (const [id, users] of peers) {
    for (const [key, at] of users) if (now - at > 8000) users.delete(key);
    if (!users.size) peers.delete(id);
  }
  const users = peers.get(doc) ?? new Map<string, number>();
  users.set(client, now);
  peers.set(doc, users);
  const info = {
    title: row.title,
    kind,
    permission,
    online: users.size,
    version: row.version,
  };
  if (kind === "boards" || kind === "slides") {
    if (content) return error(403);
    const native = one(
      kind === "boards"
        ? "select seq from board_rooms where doc=?"
        : "select seq from deck_rooms where doc=?",
      doc,
    );
    if (!native) return error();
    if (permission === "edit" || native.seq === seq)
      return { ...info, seq: native.seq };
    const data = JSON.parse(
      one(
        kind === "boards"
          ? "select scene as content from board_rooms where doc=?"
          : "select content from deck_rooms where doc=?",
        doc,
      ).content,
    );
    return {
      ...info,
      seq: native.seq,
      html: await (
        kind === "boards" ? boardPage(data) : deckPage(data, row.title)
      ).text(),
    };
  }
  if (seq !== room.seq)
    return {
      ...info,
      seq: room.seq,
      content: JSON.parse(
        one("select content from live_drafts where doc=?", doc).content,
      ),
    };
  if (content) {
    try {
      if (JSON.stringify(content).length > 2000000) return error(413);
      const next =
        kind==="todo"?todoSchema.parse(content):kind === "sheet" ? sheetRows.parse(content) : normalize(content).blocks;
      if (
        kind === "document" &&
        (kindOf(next) !== "document" || next.length > 5000)
      )
        return error(422);
      db.run("update live_drafts set content=?,seq=seq+1 where doc=?", [
        JSON.stringify(next),
        doc,
      ]);
      room.seq++;
    } catch {
      return error(422);
    }
  }
  return { ...info, seq: room.seq };
}
