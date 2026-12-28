import { tr } from "./i18n";
import { linkSync, rmSync } from "node:fs";
import { db, one, uid } from "./store";
import { file } from "./images";
import { bindingsFor, type ReferenceBinding } from "./artifact-references";

function source(owner: string, chat: string, id: string) {
  return one(
    `select a.chat from assets a join chats c on c.id=a.chat
    where a.id=? and c.owner=? and (a.chat=? or (c.expires is null and exists(
      select 1 from events e where e.chat=a.chat and e.image=a.id and e.status in ('done','artifact')
    )))`,
    id,
    owner,
    chat,
  );
}
export function canReference(owner: string, chat: string, ids: string[] = []) {
  return (
    ids.length <= 5 &&
    new Set(ids).size === ids.length &&
    ids.every((id) => source(owner, chat, id))
  );
}

// Pin external versions in the destination chat. Assets are immutable PNGs.
// A hard link keeps retries independent from the library without copying pixels.
export function withReferences<T>(
  owner: string,
  chat: string,
  ids: string[],
  settings: ReferenceBinding[] | undefined,
  enqueue: (references: string[], bindings: ReferenceBinding[]) => T,
) {
  const created: string[] = [];
  try {
    return db.transaction(() => {
      const bindings = bindingsFor(ids, settings).map(
        ({ id, role, influence }) => {
          const item = source(owner, chat, id);
          if (!item) throw Error(tr("Reference unavailable"));
          if (item.chat === chat) return { id, role, influence };
          const local = uid();
          linkSync(file(id), file(local));
          created.push(local);
          db.run("insert into assets values(?,?,?)", [local, chat, Date.now()]);
          return { id: local, role, influence, sourceId: id };
        },
      );
      return enqueue(
        bindings.map((b) => b.id),
        bindings,
      );
    })();
  } catch (error) {
    for (const id of created) rmSync(file(id), { force: true });
    throw error;
  }
}
