import { db, one, all } from "./store";
db.exec(`create table if not exists video_jobs(id text primary key,owner text,prompt text,seed integer,portrait integer,frames integer,parent text,status text,remote text,error text);
create index if not exists video_owner on video_jobs(owner);
create table if not exists prompt_stars(owner text,id text,primary key(owner,id));
create trigger if not exists clean_prompt_star after delete on events begin delete from prompt_stars where id=old.id;end;`);
for (const [name, type] of Object.entries({
  artifact: "text",
  kind: "text default 'video'",
  settings: "text",
  priority: "integer default 1",
  started: "integer",
  finished: "integer",
  progress: "integer",
  event: "text",
  refs: "text",
  client: "text",
})) {
  if (!all("pragma table_info(video_jobs)").some((c) => c.name === name))
    db.exec("alter table video_jobs add column " + name + " " + type);
}
db.exec(
  "create index if not exists video_event on video_jobs(event);create table if not exists video_boards(owner text primary key,body text)",
);

db.exec(`
create index if not exists media_artifact on video_jobs(owner,artifact);
create trigger if not exists media_lineage after insert on video_jobs when new.artifact is null begin
 update video_jobs set artifact=coalesce((select artifact from video_jobs where owner=new.owner and id=new.parent and kind=new.kind),new.id) where id=new.id;
end;`);
db.transaction(() => {
  for (const job of all(
    "select id,owner,kind,parent from video_jobs where artifact is null order by rowid",
  ))
    db.run(
      "update video_jobs set artifact=coalesce((select artifact from video_jobs where owner=? and id=? and kind=?),id) where id=?",
      [job.owner, job.parent, job.kind, job.id],
    );
})();
export function mediaEntries(owner: string) {
  return all(
    `with versions as (
 select v.artifact id,v.id mediaId,v.kind,v.prompt,v.event,e.chat,c.project,v.rowid pos,
 row_number() over(partition by v.artifact order by v.rowid desc) latest,
 count(*) over(partition by v.artifact) version,
 first_value(v.prompt) over(partition by v.artifact order by v.rowid) title,
 first_value(e.chat) over(partition by v.artifact order by e.chat is null,v.rowid) origin
 from video_jobs v left join events e on e.id=v.event left join chats c on c.id=e.chat
 where v.owner=? and v.status='done' and c.expires is null)
 select v.id,v.mediaId,v.kind,v.event,v.origin chat,c.project,v.version,substr(v.prompt,1,180) preview,
 coalesce(m.name,nullif(substr(replace(v.title,char(10),' '),1,90),''),v.kind) name,m.parent,m.tags,m.starred
 from versions v left join drive_items m on m.id=v.id and m.owner=? left join chats c on c.id=v.origin
 where latest=1 order by v.pos desc`,
    owner,
    owner,
  );
}
export function mediaHistory(owner: string, id: string) {
  const row = one(
    "select artifact from video_jobs where owner=? and (id=? or artifact=?) limit 1",
    owner,
    id,
    id,
  );
  if (!row) return new Response(null, { status: 404 });
  const versions = all(
    "select id,kind,artifact,prompt,seed,portrait,frames,parent,status,error,progress,settings from video_jobs where owner=? and artifact=? order by rowid",
    owner,
    row.artifact,
  );
  return versions.map(({ settings, ...v }) => {
    const data = JSON.parse(settings || "{}");
    if (data.shots) {
      for (const shot of data.shots) {
        if (shot.end == null)
          shot.end =
            (one(
              "select frames from video_jobs where id=? and owner=?",
              shot.id,
              owner,
            )?.frames ?? 0) / 24;
      }
      const inputs = data.shots
        .flatMap((shot: any) => [shot.id, shot.voice, shot.overlay])
        .concat(data.music)
        .filter(Boolean);
      if (
        inputs.some(
          (key: string) =>
            !one(
              "select 1 from video_jobs where owner=? and id=? and status='done'",
              owner,
              key,
            ),
        )
      ) {
        delete data.shots;
        delete data.music;
      }
    }
    return { ...v, settings: data };
  });
}
export function detachMedia(owner: string, id: string) {
  db.run(
    "update events set status='artifact_deleted',body='Artifact deleted' where id in (select event from video_jobs where owner=? and id=?)",
    [owner, id],
  );
  db.run("delete from prompt_stars where owner=? and id=?", [owner, id]);
  db.run("delete from video_jobs where owner=? and id=?", [owner, id]);
}
