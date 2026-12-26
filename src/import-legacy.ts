import { tr } from "./i18n";
import { all, one, db, index } from "./store";
const owner = process.argv[2];
if (!owner || !one("select id from visitors where id=?", owner))
  throw Error(tr("Enter the ID copied from the Guest button."));
const rows = all(
  "select distinct chat from events where chat not in (select id from chats)",
);
db.transaction(() => {
  for (const { chat } of rows) {
    db.run(
      "insert into chats(id,owner,project,expires) values(?,?,null,null)",
      [chat, owner],
    );
    for (const r of all("select * from events where chat=?", chat)) {
      for (const id of [r.image, JSON.parse(r.task || "{}").maskId])
        if (id)
          db.run("insert or ignore into assets values(?,?,?)", [
            id,
            chat,
            Date.now(),
          ]);
      index(chat, r.id, r.body);
    }
  }
})();
console.log(rows.length, tr("chats linked."));
