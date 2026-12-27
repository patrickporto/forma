import { all, db, one, owned, index } from "./store";
import { tr } from "./i18n";
import { file } from "./images";
import { rmSync } from "node:fs";

const conflict = (message: string) => new Response(message, { status: 409 });
const missing = () => new Response(tr("Unavailable"), { status: 404 });

function eraseEvent(id: string) {
  db.run("delete from chunks where source=?", [id]);
  db.run("delete from traces where event=?", [id]);
  db.run("delete from jobs where event_id=?", [id]);
  db.run("delete from response_ratings where event=?", [id]);
  db.run("delete from response_versions where event=?", [id]);
  // The library uses event IDs to locate artifacts, even after the chat text is gone.
  if (
    one(
      "select 1 from events where id=? and image is not null union all select 1 from revisions where event=? union all select 1 from uploads where event=?",
      id,
      id,
      id,
    )
  ) {
    db.run(
      "update events set status='artifact',body='',task=case when role='assistant' then task end where id=?",
      [id],
    );
  } else db.run("delete from events where id=?", [id]);
}

export function deleteItem(
  owner: string,
  kind: "message" | "revision" | "image",
  id: string,
  busy: (chat: string) => boolean,
) {
  const result = db.transaction(() => {
    const item = one(
      kind === "revision"
        ? "select * from revisions where id=?"
        : kind === "image"
          ? "select * from assets where id=?"
          : "select * from events where id=? and status!='artifact'",
      id,
    );
    if (!item || !owned(item.chat, owner)) return missing();
    const chat = item.chat;
    if (
      busy(chat) ||
      one(
        "select 1 from events where chat=? and status in ('queued','running')",
        chat,
      )
    )
      return conflict(tr("Wait for generation to finish before deleting."));
    if (kind === "message") {
      const question = one(
        "select question from response_versions where event=?",
        id,
      )?.question;
      const root =
        item.role === "assistant" && item.image
          ? (JSON.parse(item.task || "{}").variationRoot ?? id)
          : id;
      const targets = all(
        `select id from events where chat=? and (id=? or id=? or
        id in (select event from response_versions where question=?) or
        (role='assistant' and json_valid(task) and json_extract(task,'$.variationRoot')=?))`,
        chat,
        id,
        root,
        question ?? null,
        root,
      );
      for (const target of targets) eraseEvent(target.id);
      return { ok: true };
    }
    if (
      one(
        "select 1 from publications where chat=? and (revision=? or artifact=?)",
        chat,
        id,
        id,
      )
    )
      return conflict(
        tr("Unpublish this version or publish another one first."),
      );
    if (kind === "revision") {
      const next = one(
        "select * from revisions where doc=? and chat=? and id<>? order by version desc limit 1",
        item.doc,
        chat,
        id,
      );
      if (!next) return conflict(tr("Delete the last version from Artifacts."));
      db.run("delete from chunks where source=?", [id]);
      db.run("delete from revisions where id=?", [id]);
      eraseEvent(item.event);
      if (next.version < item.version)
        index(chat, next.id, next.body, next.title);
      return { ok: true, version: next.version };
    }
    // History links can move, but a recipe must never silently use a different input.
    const anchor = one(
      `select coalesce(e.parent, root.image) as image from events e
       left join events root on root.chat=e.chat and root.id=json_extract(e.task,'$.variationRoot')
       where e.chat=? and e.image=? and e.role='assistant'`, chat, id,
    )?.image ?? one(
      `select image from events where chat=? and image is not null and image<>?
       and json_extract(task,'$.variationRoot') in (select id from events where chat=? and image=?)
       order by rowid limit 1`, chat, id, chat, id,
    )?.image ?? one(
      "select image from events where chat=? and parent=? and image is not null order by rowid limit 1",
      chat, id,
    )?.image ?? null;
    if (anchor)
      db.run(
        `insert or ignore into drive_items(owner,id,chat,parent,name,tags,starred)
         select owner,?,chat,parent,name,tags,starred from drive_items where owner=? and id=?`,
        [anchor, owner, id],
      );
    db.run(
      `update events set task=json_object('detached',1,'variationRoot',json_extract(task,'$.variationRoot'))
       where chat=? and role='assistant' and json_valid(task) and (
         json_extract(task,'$.imageId')=? or json_extract(task,'$.maskId')=? or
         json_extract(task,'$.composite.foreground')=? or
         exists(select 1 from json_each(task,'$.references') where value=?))`,
      [chat, id, id, id, id],
    );
    db.run("update events set parent=nullif(?,image) where chat=? and parent=?", [anchor, chat, id]);
    const rows = all(
      "select id,role from events where image=? and chat=?",
      id,
      chat,
    );
    for (const row of rows) {
      if (row.role === "assistant") {
        const variants = all(
          "select id from events where chat=? and role='assistant' and json_valid(task) and json_extract(task,'$.variationRoot')=? order by rowid",
          chat,
          row.id,
        );
        for (const [i, v] of variants.entries())
          db.run(
            "update events set task=json_set(task,'$.variationRoot',?) where id=?",
            [i ? variants[0].id : null, v.id],
          );
      }
      db.run("update events set image=null where id=?", [row.id]);
      if (row.role === "assistant") eraseEvent(row.id);
    }
    db.run("delete from assets where chat=? and id=?", [chat, id]);
    db.run("delete from drive_items where owner=? and id=?", [owner, id]);
    return { ok: true };
  })();
  if (kind === "image" && !(result instanceof Response))
    rmSync(file(id), { force: true });
  return result;
}
