import { db, one } from "./store";
import { boardSchema, readBoard, type Board } from "./whiteboard";
import { z } from "zod";

db.exec(`CREATE TABLE IF NOT EXISTS board_rooms(doc TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,scene TEXT NOT NULL,seq INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS board_cleanup AFTER DELETE ON revisions WHEN NOT EXISTS (SELECT 1 FROM revisions WHERE doc=old.doc) BEGIN DELETE FROM board_rooms WHERE doc=old.doc; END;`);
const roomAction = z.object({
  action: z.enum(["start", "stop", "status"]),
  scene: boardSchema.optional(),
});
const invalid = () => new Response(null, { status: 404 });
export function manageBoard(owner: string, doc: string, body: unknown) {
  const r = one(
    "select r.blocks from revisions r join chats c on c.id=r.chat where r.doc=? and c.owner=? and c.expires is null order by r.version desc limit 1",
    doc,
    owner,
  );
  const input = roomAction.safeParse(body);
  if (!r || !readBoard(JSON.parse(r.blocks)) || !input.success)
    return invalid();
  if (input.data.action === "stop")
    db.run("delete from board_rooms where doc=?", [doc]);
  if (input.data.action === "start" && input.data.scene)
    db.run("insert or ignore into board_rooms values(?,?,?,1)", [
      doc,
      crypto.randomUUID(),
      JSON.stringify(input.data.scene),
    ]);
  return {
    token: one("select token from board_rooms where doc=?", doc)?.token ?? null,
  };
}
const camera = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().min(0.01).max(100),
});
const sync = z.object({
  token: z.string().uuid(),
  client: z.string().uuid(),
  seq: z.number().int(),
  camera,
  patch: boardSchema.optional(),
  deleted: z.array(z.string().max(128)).max(3000).default([]),
});
const peers = new Map<
  string,
  { token: string; at: number; camera: z.infer<typeof camera> }
>();
export function syncBoard(body: unknown) {
  const input = sync.safeParse(body);
  if (!input.success) return new Response(null, { status: 422 });
  const { token, client, seq, camera, patch, deleted } = input.data;
  const r = one("select scene,seq from board_rooms where token=?", token);
  if (!r) return invalid();
  const now = Date.now();
  peers.set(client, { token, at: now, camera });
  const others = [];
  for (const [key, peer] of peers) {
    if (now - peer.at > 8000) peers.delete(key);
    else if (peer.token === token && key !== client)
      others.push({ id: key, ...peer.camera });
  }
  let scene: Board | undefined;
  if (patch) {
    const old = JSON.parse(r.scene) as Board;
    const byId = new Map(old.elements.map((e) => [e.id, e]));
    for (const key of deleted) byId.delete(key);
    for (const e of patch.elements) byId.set(e.id, e);
    const elements = [...byId.values()];
    const used = new Set(
      elements.map((e) => (e as { fileId?: string }).fileId),
    );
    const files = Object.fromEntries(
      Object.entries({ ...old.files, ...patch.files }).filter(([key]) =>
        used.has(key),
      ),
    );
    const parsed = boardSchema.safeParse({
      elements,
      files,
      background: patch.background,
    });
    if (!parsed.success) return new Response(null, { status: 413 });
    scene = parsed.data;
    db.run("update board_rooms set scene=?,seq=seq+1 where token=?", [
      JSON.stringify(scene),
      token,
    ]);
    r.seq++;
  } else if (seq !== r.seq) scene = JSON.parse(r.scene);
  return { seq: r.seq, scene, others };
}
export function liveBoard(doc: string) {
  const room = one("select scene from board_rooms where doc=?", doc);
  return room ? boardSchema.parse(JSON.parse(room.scene)) : undefined;
}
export function boardPage(board?: Board) {
  const data = board ? JSON.stringify(board).replaceAll("<", "\\u003c") : "";
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Forma · Whiteboard</title><link rel="stylesheet" href="/assets/board-canvas.css"></head><body><div id="board"></div><script type="application/json" id="snapshot">${data}</script><script src="/assets/board-assets.js"></script><script type="module" src="/assets/board-canvas.js"></script></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy":
          "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data: blob:; worker-src 'self' blob:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
      },
    },
  );
}
