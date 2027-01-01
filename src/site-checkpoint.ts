import type { Database } from "bun:sqlite";
export function initSiteCheckpoints(db: Database) {
  db.exec(`create table if not exists site_checkpoints(event text primary key,base text,plan text,html text);
 create trigger if not exists clear_site_checkpoint after delete on events begin delete from site_checkpoints where event=old.id;end;`);
}
export function checkpoint(db: Database, event: string, base: string) {
  const saved = db
    .query("select plan,html from site_checkpoints where event=? and base=?")
    .get(event, base) as { plan: string; html?: string } | null;
  return {
    ...saved,
    save(plan: string, html?: string) {
      db.run(
        "insert or replace into site_checkpoints(event,base,plan,html) select id,?,?,? from events where id=?",
        [base, plan.slice(0, 4800), html ?? null, event],
      );
    },
    clear() {
      db.run("delete from site_checkpoints where event=?", [event]);
    },
  };
}
