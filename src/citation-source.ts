import { one, owned } from "./store";
import { passages, sourceExcerpt } from "./rag";
import { createHash } from "node:crypto";

type Web = { url: string; title: string; snippet: string };
export type Evidence = {
  body: string;
  source?: string;
  id?: number;
  part?: number;
  webSource?: Web;
  revision?: boolean;
  title?: string;
};
const fingerprint = (s: string) => createHash("sha256").update(s).digest("hex");
export function citationRecord(x: Evidence, question: string) {
  if (x.webSource) return { ...x.webSource, kind: "web", snippet: x.body };
  const origin = x.title
    ? undefined
    : one(
        "select name as title from uploads where id=? union all select title from revisions where id=? union all select title from chats where id=(select chat from events where id=?)",
        x.source,
        x.source,
        x.source,
      );
  return {
    kind: "local",
    snippet: x.id ? sourceExcerpt(x.body, question) : undefined,
    title: x.title ?? origin?.title,
    source: x.source,
    chunk: x.id,
    part: x.part,
    revision: x.revision,
    hash: fingerprint(x.body),
  };
}
export function verifyCitation(event: string, n: number, owner: string) {
  const trace = one("select chat,sources from traces where event=?", event);
  if (!trace || !owned(trace.chat, owner)) return;
  const ref = JSON.parse(trace.sources || "[]")?.[n - 1];
  if (ref?.kind !== "local") return;
  const origin = one(
    `select chat from uploads where id=? union all select chat from revisions where id=? union all select chat from events where id=?`,
    ref.source,
    ref.source,
    ref.source,
  );
  if (!origin || !owned(origin.chat, owner)) return;
  const chat = origin.chat;
  const file = one(
    "select name from uploads where chat=? and id=? and event is not null",
    chat,
    ref.source,
  );
  const revision = one(
    "select doc,version,title from revisions where chat=? and id=?",
    chat,
    ref.source,
  );
  const message = one(
    "select id,role,body,status from events where chat=? and id=?",
    chat,
    ref.source,
  );
  let body: string | undefined;
  if (ref.chunk)
    body = one(
      "select body from chunks where chat=? and source=? and id=?",
      chat,
      ref.source,
      ref.chunk,
    )?.body;
  else if (file && Number.isInteger(ref.part))
    body = passages(
      one("select content from uploads where id=?", ref.source).content,
      file.name,
    )[ref.part];
  else if (revision && ref.revision)
    body = one("select body from revisions where id=?", ref.source)?.body;
  if (!body && revision && ref.chunk) {
    const saved = one("select body from revisions where id=?", ref.source);
    if (saved)
      body = passages(saved.body, revision.title).find(
        (part) => fingerprint(part) === ref.hash,
      );
  }
  if (!body || fingerprint(body) !== ref.hash) return;
  const page =
    Number(body.split("\n", 1)[0].match(/› Page (\d+)/)?.[1]) || undefined;
  if (file) return { body, file: ref.source, title: file.name, page };
  if (revision) return { body, ...revision };
  if (message) return { body, chat, event: message.id, role: message.role };
}
