import { bytesPerToken, messageOverhead, messageLimit } from "./context-usage";
export const historyTokens = Math.min(
  64000,
  Math.max(2048, Math.floor(Number(process.env.CHAT_HISTORY_TOKENS) || 12000)),
);
import type { Database } from "bun:sqlite";

export function initContext(db: Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS chat_context(
      chat TEXT PRIMARY KEY, through_event TEXT, digest TEXT NOT NULL DEFAULT '', generation INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS compactions(chat text, created integer, count integer, beforeTokens integer, afterTokens integer, manual integer, throughId text);
    CREATE INDEX IF NOT EXISTS compactions_chat ON compactions(chat);
    CREATE TRIGGER IF NOT EXISTS clear_compactions AFTER DELETE ON chat_context
    BEGIN DELETE FROM compactions WHERE chat=old.chat; END;
    CREATE TRIGGER IF NOT EXISTS context_changed AFTER UPDATE OF body,role,image,status ON events
    BEGIN DELETE FROM chat_context WHERE chat=old.chat; END;
    CREATE TRIGGER IF NOT EXISTS context_deleted AFTER DELETE ON events
    BEGIN DELETE FROM chat_context WHERE chat=old.chat; END;
    CREATE TRIGGER IF NOT EXISTS context_removed AFTER DELETE ON chats
    BEGIN DELETE FROM chat_context WHERE chat=old.id; END;
  `);
}
type Row = {
  id: string;
  role: "assistant" | "user";
  body: string;
  image: string | null;
  status: string;
};
type Turn = { role: Row["role"]; content: string };
const bytes = (s: string) => Buffer.byteLength(s);
function clip(text: string, limit: number) {
  if (bytes(text) <= limit) return text;
  const b = Buffer.from(text);
  const end = Math.floor((limit - 12) * 0.36);
  return (
    b
      .subarray(0, limit - end - 12)
      .toString()
      .replace(/�$/, "") +
    "\n[…]\n" +
    b.subarray(-end).toString().replace(/^�/, "")
  );
}

// The current event is always supplied separately, including on delivery retries.
export function prepareHistory(
  db: Database,
  chat: string,
  current: string | null,
  format: (row: Row) => string,
  tokens = historyTokens,
) {
  const manual = current === null;
  let folded = 0;
  const budget =
    Math.min(64000, Math.max(2048, Math.floor(tokens))) * bytesPerToken;
  const cap = Math.min(4200, Math.floor(budget * 0.22));
  db.run("insert or ignore into chat_context(chat) values(?)", [chat]);
  const cached = db
    .query<
      { digest: string; through_event: string | null; generation: number },
      [string]
    >("select * from chat_context where chat=?")
    .get(chat);
  const digest = clip(cached?.digest ?? "", cap);
  const recent: Turn[] = [];
  const ids: string[] = [];
  let size = bytes(digest),
    through = "",
    count = 0;
  const excerpts: string[] = [];
  const query = db.query<
    Row,
    [string, string, string, string, string]
  >(`select id,role,body,image,status from events where chat=?
    and rowid < coalesce((select rowid from events where chat=? and id=?),${manual ? "9223372036854775807" : "0"})
    and rowid > coalesce((select rowid from events where chat=? and id=?),0)
    and status in ('done','data','ui','choices','stopped') and (status!='stopped' or body!='') order by rowid desc`);
  for (const row of query.iterate(
    chat,
    chat,
    current ?? "",
    chat,
    cached?.through_event ?? "",
  )) {
    const content =
      recent.length === 0 && !through
        ? clip(format(row), budget - cap - messageOverhead)
        : format(row);
    const cost = bytes(content) + messageOverhead;
    if (
      !through &&
      recent.length < (manual ? 2 : messageLimit) &&
      (manual || size + cost <= budget)
    ) {
      ids.unshift(row.id);
      recent.unshift({ role: row.role, content });
      size += cost;
      continue;
    }
    if (!through) {
      // Leave headroom for several more turns before another summary is needed.
      through = row.id;
      while (
        !manual &&
        (recent.length > 12 || (recent.length > 1 && size > budget * 0.6))
      ) {
        through = ids.shift()!;
        const turn = recent.shift()!;
        size -= bytes(turn.content) + messageOverhead;
        folded += bytes(turn.content) + messageOverhead;
        excerpts.push(turn.role + ": " + clip(turn.content, 2200));
        count++;
      }
      excerpts.reverse();
    }
    count++;
    folded += cost;
    excerpts.push(row.role + ": " + clip(content, 2200));
    if (excerpts.length > 80) excerpts.splice(40, 1);
  }
  const transcript = clip(
    excerpts.reverse().join("\n"),
    Math.min(24000, budget),
  );
  const fallback = clip([digest, transcript].filter(Boolean).join("\n"), cap);
  return {
    recent,
    digest,
    count,
    transcript,
    fallback,
    cap,
    beforeTokens: Math.ceil((folded + bytes(digest)) / bytesPerToken),
    save: db.transaction((text: string) => {
      if (!through || !cached) return false;
      const saved = !!db.run(
        "update chat_context set through_event=?,digest=?,generation=generation+1 where chat=? and generation=? and through_event is ?",
        [
          through,
          clip(text, cap),
          chat,
          cached.generation,
          cached.through_event,
        ],
      ).changes;
      if (saved)
        db.run("insert into compactions values(?,?,?,?,?,?,?)", [
          chat,
          Date.now(),
          count,
          Math.ceil((folded + bytes(digest)) / bytesPerToken),
          Math.ceil(bytes(clip(text, cap)) / bytesPerToken),
          Number(manual),
          through,
        ]);
      return saved;
    }),
  };
}
