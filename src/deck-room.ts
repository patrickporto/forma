import { db, one } from "./store";
import { deckSchema, readDeck, type Deck } from "./deck";
import { z } from "zod";
db.exec(`CREATE TABLE IF NOT EXISTS deck_rooms(doc TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, content TEXT NOT NULL, seq INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS deck_cleanup AFTER DELETE ON revisions WHEN NOT EXISTS (SELECT 1 FROM revisions WHERE doc=old.doc) BEGIN DELETE FROM deck_rooms WHERE doc=old.doc; END;`);
const missing = () => new Response(null, { status: 404 });
export function manageDeck(owner: string, doc: string, body: unknown) {
  const row = one(
    "select r.blocks from revisions r join chats c on c.id=r.chat where r.doc=? and c.owner=? and c.expires is null order by r.version desc limit 1",
    doc,
    owner,
  );
  const data = z
    .object({
      action: z.enum(["start", "stop", "status"]),
      deck: deckSchema.optional(),
    })
    .safeParse(body);
  if (!row || !readDeck(JSON.parse(row.blocks)) || !data.success)
    return missing();
  if (data.data.action === "start" && data.data.deck)
    db.run("insert or ignore into deck_rooms values(?,?,?,1)", [
      doc,
      crypto.randomUUID(),
      JSON.stringify(data.data.deck),
    ]);
  if (data.data.action === "stop")
    db.run("delete from deck_rooms where doc=?", [doc]);
  return {
    token: one("select token from deck_rooms where doc=?", doc)?.token ?? null,
  };
}
export function liveDeck(doc: string): Deck | undefined {
  const r = one("select content from deck_rooms where doc=?", doc);
  return r ? deckSchema.parse(JSON.parse(r.content)) : undefined;
}
const sync = z.object({
  token: z.string().uuid(),
  seq: z.number().int(),
  deck: deckSchema.optional(),
});
export function syncDeck(body: unknown) {
  const parsed = sync.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 422 });
  const { token, seq, deck } = parsed.data;
  const room = one("select seq from deck_rooms where token=?", token);
  if (!room) return missing();
  if (seq !== room.seq)
    return {
      seq: room.seq,
      deck: JSON.parse(
        one("select content from deck_rooms where token=?", token).content,
      ),
    };
  if (deck) {
    db.run("update deck_rooms set content=?,seq=seq+1 where token=?", [
      JSON.stringify(deck),
      token,
    ]);
    return { seq: seq + 1 };
  }
  return { seq };
}
export function deckPage(deck?: Deck, title = "Forma") {
  const snapshot = deck
    ? JSON.stringify({
        ...deck,
        slides: deck.slides
          .filter((s) => !s.hidden)
          .map((s) => ({ ...s, notes: "", comments: [] })),
      }).replaceAll("<", "\\u003c")
    : "";
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</title><link rel="stylesheet" href="/assets/deck-studio.css"></head><body><div id="root"></div><script type="application/json" id="snapshot">${snapshot}</script><script type="module" src="/assets/deck-studio.js"></script></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy":
          "default-src 'self'; img-src data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
      },
    },
  );
}
