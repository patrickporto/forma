import type { Evidence } from "./citation-source";
import { terms, relevantText, passages } from "./rag";
import { tr } from "./i18n";
import { extname } from "node:path";
import { all, db, one, index, uid, owned } from "./store";
const formats = [
  "pdf",
  "docx",
  "odt",
  "pptx",
  "txt",
  "md",
  "csv",
  "tsv",
  "xlsx",
  "jsonl",
  "json",
];
const active = new Map<string, string>();
export function ingestionProgress(owner: string, id: string) {
  return active.get(owner + ":" + id) ?? "";
}
export async function uploadFile(
  chat: string,
  owner: string,
  file: File,
  request: Request,
) {
  if (!owned(chat, owner))
    return new Response(tr("Chat unavailable"), { status: 404 });
  const ext = extname(file.name).slice(1).toLowerCase();
  if (!formats.includes(ext))
    return new Response(tr("Unsupported format."), { status: 415 });
  const key = owner + ":" + request.headers.get("X-Ingestion")?.slice(0, 36);
  const bytes = await file.arrayBuffer();
  const child = Bun.spawn(
    ["python3", import.meta.dir + "/extract.py", ext, process.execPath],
    {
      stdin: new Uint8Array(bytes),
      stdout: "pipe",
      stderr: "pipe",
      timeout: ext === "pdf" ? 210000 : 60000,
    },
  );
  const cancel = () => child.kill();
  request.signal.addEventListener("abort", cancel, { once: true });
  if (request.signal.aborted) cancel();
  active.set(key, tr("Extracting text"));
  async function readProgress() {
    const decoder = new TextDecoder();
    let pending = "";
    for await (const chunk of child.stderr) {
      const lines = (pending + decoder.decode(chunk, { stream: true })).split(
        "\n",
      );
      pending = lines.pop()!.slice(-120);
      for (const line of lines)
        if (/^OCR \d+\/\d+$/.test(line)) active.set(key, line);
    }
  }
  const [code, text] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    readProgress(),
  ]).finally(() => {
    active.delete(key);
    request.signal.removeEventListener("abort", cancel);
  });
  if (request.signal.aborted) return new Response(null, { status: 499 });
  if (code !== 0 || !text) {
    const msg =
      code === 7 || child.signalCode
        ? tr("Extraction timed out. Split the document and try again.")
        : code === 6
          ? tr("Split the PDF into files with at most 100 pages requiring OCR.")
          : code === 5
            ? tr("Install poppler-utils on the server.")
            : code === 4
              ? tr("The file exceeds 5,000,000 characters.")
              : code === 3 && ext === "pdf"
                ? tr("No readable text found after OCR.")
                : tr(
                    "Empty, protected or invalid file. Use UTF-8 for text files.",
                  );
    return new Response(msg, { status: 422 });
  }
  if (!owned(chat, owner))
    return new Response(tr("Chat unavailable"), { status: 404 });
  const id = uid();
  const name = file.name.replace(/[\x00-\x1f/\\]/g, "_").slice(-220);
  db.run(
    "insert into uploads(id,chat,name,content,original,created) values(?,?,?,?,?,?)",
    [id, chat, name, text, new Uint8Array(bytes), Date.now()],
  );
  return { id, name };
}
export function download(id: string, owner: string) {
  const file = one(
    "select u.name,u.original from uploads u join chats c on c.id=u.chat where u.id=? and u.event is not null and c.owner=? and (c.expires is null or c.expires>?)",
    id,
    owner,
    Date.now(),
  );
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.original, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" +
        encodeURIComponent(file.name).replaceAll("'", "%27"),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
export function bindFiles(chat: string, ids: string[], event: string) {
  for (const id of ids) {
    const item = one(
      "select name,content from uploads where chat=? and id=? and event is null",
      chat,
      id,
    );
    if (!item) throw Error(tr("Attachment unavailable"));
    db.run("update uploads set event=? where id=?", [event, id]);
    index(chat, id, item.content, item.name);
  }
}
// Read bounded candidates from the persisted index instead of decoding every
// large attachment on every turn. Private chats have no persisted passages.
function attachmentExcerpt(
  chat: string,
  id: string,
  question: string,
  budget: number,
  selectedSources: Evidence[],
) {
  const range = one(
    "select min(id) lo,max(id) hi from chunks where chat=? and source=?",
    chat,
    id,
  );
  if (range.lo == null) {
    return relevantText(
      one("select content from uploads where chat=? and id=?", chat, id)
        .content,
      question,
      budget,
    );
  }
  const keys = terms(question);
  const ranked = keys.length
    ? all(
        "select k.id,k.body from search join chunks k on k.id=search.rowid where k.chat=? and k.source=? and search match ? order by rank limit 40",
        chat,
        id,
        keys.map((w) => JSON.stringify(w)).join(" OR "),
      )
    : [];
  const selected = new Map<number, string>();
  let used = 0;
  function include(row: { id: number; body: string }) {
    if (!row || selected.has(row.id) || used + row.body.length + 5 > budget)
      return;
    selected.set(row.id, row.body);
    selectedSources.push({ id: row.id, source: id, body: row.body });
    used += row.body.length + 5;
  }
  for (const row of ranked) include(row);
  const count = Math.max(3, Math.ceil(budget / 1100));
  for (let i = 0; i < count && used < budget - 100; i++) {
    const at = range.lo + Math.floor((i * (range.hi - range.lo)) / (count - 1));
    include(
      one(
        "select id,body from chunks where chat=? and source=? and id>=? order by id limit 1",
        chat,
        id,
        at,
      ),
    );
  }
  return [...selected]
    .sort(([a], [b]) => a - b)
    .map(([, body]) => body)
    .join("\n…\n");
}
export function fileContext(
  chat: string,
  question: string,
  sources: Evidence[],
) {
  const docs = all(
    "select id,name,length(content) size from uploads where chat=? and event is not null order by created desc,rowid desc limit 6",
    chat,
  );
  if (!docs.length) return "";
  const budget = Math.floor(40000 / docs.length);
  const result = docs.map((d) => {
    const selected: Evidence[] = [];
    const excerpt =
      d.size > budget
        ? attachmentExcerpt(chat, d.id, question, budget, selected)
        : one("select content from uploads where chat=? and id=?", chat, d.id)
            .content;
    if (!selected.length) {
      const parts = passages(
        d.size > budget
          ? one("select content from uploads where id=?", d.id).content
          : excerpt,
        d.name,
      );
      for (const [part, body] of parts.entries()) {
        if (selected.length >= 60) break;
        if (
          d.size <= budget ||
          excerpt.includes(body.slice(body.indexOf("\n") + 1))
        )
          selected.push({ body, part, source: d.id });
      }
    }
    selected.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
    const references = selected.map((x) => {
      let index = sources.findIndex(
        (y) => y.source === d.id && y.body === x.body,
      );
      if (index < 0) index = sources.push(x) - 1;
      sources[index].title = x.body.startsWith(d.name + " › ")
        ? x.body.split("\n", 1)[0].slice(0, 160)
        : d.name;
      return index + 1;
    });
    return {
      file: d.name,
      partial: d.size > budget,
      references: references.map((n) => ({ n, text: sources[n - 1].body })),
      excerpt:
        !references.length || references.length >= 60 ? excerpt : undefined,
    };
  });
  return "Recent attachments: " + JSON.stringify(result) + "\n";
}
