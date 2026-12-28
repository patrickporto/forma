import {mediaEntries,detachMedia} from "./media-catalog";
import {imageHistories} from "./image-history";
import "./style-store";
import "./knowledge";
import { tr } from "./i18n";
import { db, one, all, uid, index } from "./store";
import { file } from "./images";
import { rmSync } from "node:fs";
import { z } from "zod";

db.exec(`
create table if not exists drive_items(
 owner text not null,id text not null,chat text,parent text,name text,
 tags text not null default '[]',starred integer not null default 0,
 primary key(owner,id)
);
create index if not exists drive_parent on drive_items(owner,parent);
create index if not exists drive_chat on drive_items(chat);
create trigger if not exists drive_cleanup after delete on chats
begin delete from drive_items where chat=old.id; end;
create index if not exists event_image on events(image);
`);

function knowledgePreview(raw: string) {
  const {entryCount, topics} = JSON.parse(raw);
  return {entryCount, topics, preview: topics.join(" · ")};
}
function rawDrive(owner: string) {
  const entries = all(
    `with sources as (
 select r.doc id, r.chat, r.title name, case when json_extract(r.blocks,'$[0].props.language')='html' then 'html' when json_extract(r.blocks,'$[0].props.language')='forma-todo' then 'todo' when json_extract(r.blocks,'$[0].props.language')='forma-sheet' then 'sheet' when json_extract(r.blocks,'$[0].props.language')='forma-whiteboard' then 'whiteboard' when json_extract(r.blocks,'$[0].props.language')='forma-slides' then 'slides' else 'doc' end kind,
 r.version,substr(r.body,1,170) preview,r.event event
 from revisions r join chats c on c.id=r.chat
 where c.owner=? and c.expires is null and r.version=(select max(v.version) from revisions v where v.doc=r.doc)
 union all
 select u.id,u.chat,u.name,'file',null,substr(u.content,1,170),u.event from uploads u join chats c on c.id=u.chat
 where c.owner=? and c.expires is null and u.event is not null
 union all
 select a.id,a.chat,case when e.role='assistant' then substr(coalesce(nullif(e.body,''),json_extract(e.task,'$.prompt'),?),1,100) else ?||substr(a.id,1,6) end,'image',null,json_object('parent',e.parent,'variationRoot',case when e.role='assistant' and json_valid(e.task) then json_extract(e.task,'$.variationRoot') end,'customName', (select name from drive_items where owner=c.owner and id=a.id)),e.id
 from assets a join chats c on c.id=a.chat join events e on e.rowid=(select min(v.rowid) from events v where v.image=a.id and v.status in ('done','artifact') and v.chat=a.chat)
 where c.owner=? and c.expires is null
 )
 select s.id,s.chat,s.kind,coalesce(m.name,s.name) name,s.version,s.preview,s.event,c.project,m.parent,m.tags,m.starred,e.rowid position,p.published,r.version publicVersion
 from sources s join chats c on c.id=s.chat join events e on e.id=s.event left join drive_items m on m.owner=c.owner and m.id=s.id left join publications p on p.artifact=s.id and p.chat=s.chat left join revisions r on r.id=p.revision
 union all select p.id,null,'persona',json_extract(p.data,'$.name'),p.version,json_object('mode',json_extract(p.data,'$.mode'),'preview',coalesce(nullif(json_extract(p.data,'$.summary'),''),substr(json_extract(p.data,'$.identity'),1,170))),null,null,m.parent,m.tags,m.starred,p.rowid,null,null
 from personas p join drive_items m on m.id=p.id and m.owner=p.owner where p.owner=? and p.version=(select max(version) from personas where id=p.id)
 union all select k.id,null,'knowledge',json_extract(k.data,'$.name'),k.version,json_object('entryCount',json_array_length(k.data,'$.entries'),'topics',json((select json_group_array(json_extract(value,'$.name')) from json_each(k.data,'$.entries') where key<3))),null,null,m.parent,m.tags,m.starred,k.rowid,null,null
 from knowledge k join drive_items m on m.id=k.id and m.owner=k.owner where k.owner=? and k.version=(select max(version) from knowledge where id=k.id)
 union all select s.id,null,'style',json_extract(s.data,'$.name'),s.version,json_extract(s.data,'$.description'),null,null,m.parent,m.tags,m.starred,s.rowid,null,null
 from style_presets s join drive_items m on m.id=s.id and m.owner=s.owner where s.owner=? and s.version=(select max(version) from style_presets where id=s.id)
 union all select id,null,'folder',name,null,'',null,null,parent,tags,starred,rowid,null,null from drive_items where owner=? and chat is null
 order by position desc`,
    owner,
    owner,
    tr("Image"),
    tr("Image") + " ",
    owner,
    owner,
    owner,owner,owner,
  );
  return [...mediaEntries(owner),...entries].map((r) => ({
    ...r,
    ...(r.kind === "persona" ? JSON.parse(r.preview) : {}),
    ...(r.kind === "knowledge" ? knowledgePreview(r.preview) : {}),
    tags: JSON.parse(r.tags || "[]"),
    starred: !!r.starred,
  }));
}
function imageGroups(entries:ReturnType<typeof rawDrive>){
  return imageHistories(entries.filter(r=>r.kind==="image").reverse().map(item=>({
    ...JSON.parse(item.preview),item,id:item.event,chat:item.chat,image:item.id,status:"done"
  })));
}
export function drive(owner:string){
  const entries=rawDrive(owner);
  const visible=new Map();
  for(const group of imageGroups(entries)){
    const latest=group.at(-1)!.item;
    const metadata=group.find(v=>v.item.parent)?.item;
    const published=group.findLast(v=>v.item.published)?.item;
    visible.set(latest.id,{
      ...latest,preview:"",name:group.find(v=>v.customName)?.customName??group[0].item.name,
      parent:metadata?.parent??null,starred:group.some(v=>v.item.starred),
      tags:[...new Set(group.flatMap(v=>v.item.tags))],
      published:published?.published,publishedImage:published?.id,
      imageVersions:group.map(v=>v.item.id),imageEvents:group.map(v=>v.id),version:group.length>1?group.length:null
    });
  }
  return entries.flatMap(r=>r.kind!=="image"?[r]:visible.has(r.id)?[visible.get(r.id)]:[]);
}
const name = z
  .string()
  .trim()
  .min(1)
  .max(220)
  .regex(/^[^\x00-\x1f/\\]+$/);
const ids = z.array(z.uuid()).min(1).max(500);
const parent = z.uuid().nullable();
const changes = z.discriminatedUnion("action", [
  z.object({ action: z.literal("folder"), name, parent }),
  z.object({ action: z.literal("rename"), id: z.uuid(), name }),
  z.object({ action: z.literal("move"), ids, parent }),
  z.object({ action: z.literal("star"), ids, starred: z.boolean() }),
  z.object({
    action: z.literal("tags"),
    ids,
    add: z.array(z.string().trim().min(1).max(36)).max(32),
    remove: z.array(z.string().max(36)).max(32),
  }),
  z.object({ action: z.literal("delete"), ids }),
]);
function fail(message: string): never {
  throw new Error(message);
}
export function mutateDrive(owner: string, input: unknown) {
  const parsed = changes.safeParse(input);
  if (!parsed.success)
    return new Response(tr("Check the names and selection."), { status: 400 });
  const op = parsed.data;
  const files: string[] = [],mediaFiles:string[]=[];
  try {
    const result = db.transaction(() => {
      const entries=rawDrive(owner);
      const items = new Map<string, any>(entries.map((r) => [r.id, r]));
      if (
        "parent" in op &&
        op.parent &&
        items.get(op.parent)?.kind !== "folder"
      )
        fail(tr("Folder unavailable."));
      function unique(title: string, parent: string | null, id?: string) {
        if (
          one(
            "select 1 from drive_items where owner=? and parent is ? and chat is null and name=? collate nocase and id<>?",
            owner,
            parent,
            title,
            id ?? "",
          )
        )
          fail(tr("A folder with this name already exists here."));
      }
      if (op.action === "folder") {
        unique(op.name, op.parent);
        const id = uid();
        db.run(
          "insert into drive_items(owner,id,parent,name) values(?,?,?,?)",
          [owner, id, op.parent, op.name],
        );
        return { id };
      }
      const selected = new Set(op.action === "rename" ? [op.id] : op.ids);
      for(const group of imageGroups(entries)){
        if(selected.has(group.at(-1)!.image)){
          for(const v of group)selected.add(v.image);
        }
      }
      if (op.action === "move") {
        let cursor = op.parent;
        while (cursor) {
          if (selected.has(cursor))
            fail(tr("A folder cannot be moved into itself."));
          cursor = items.get(cursor)?.parent;
        }
      }
      for (const id of selected) {
        const item = items.get(id);
        if (!item) fail(tr("Item unavailable."));
        db.run(
          "insert or ignore into drive_items(owner,id,chat) values(?,?,?)",
          [owner, id, item.chat??(item.mediaId?"":null)],
        );
        if (op.action === "move") {
          if (item.kind === "folder") unique(item.name, op.parent, id);
          db.run("update drive_items set parent=? where owner=? and id=?", [
            op.parent,
            owner,
            id,
          ]);
        } else if (op.action === "rename") {
          if (item.kind === "folder") unique(op.name, item.parent, id);
          if(item.kind==="style"){
            if(op.name.length>100)fail(tr("Invalid image settings."));
            db.run("insert into style_presets select id,owner,version+1,json_set(data,'$.name',?) from style_presets where owner=? and id=? and version=?",[op.name,owner,id,item.version]);
          }else if(item.kind==="knowledge"){
            if(op.name.length>160)fail(tr("Check names, links and field lengths."));
            db.run("insert into knowledge select owner,id,version+1,json_set(data,'$.name',?),? from knowledge where owner=? and id=? and version=?",[op.name,Date.now(),owner,id,item.version]);
          }else if (item.kind === "persona") {
            if (op.name.length>80) fail(tr("Enter a name and description."));
            db.run("insert into personas select id,owner,version+1,json_set(data,'$.name',?) from personas where owner=? and id=? and version=?", [op.name,owner,id,item.version]);
          } else if (item.kind === "file") {
            const original = one("select content from uploads where id=?", id);
            db.run("update uploads set name=? where id=?", [op.name, id]);
            db.run("delete from chunks where source=?", [id]);
            index(item.chat, id, original.content, op.name);
          } else if (item.kind === "slides" || item.kind === "whiteboard" || item.kind === "todo" || item.kind === "sheet" || item.kind === "doc" || item.kind === "html") {
            if (op.name.length > 180)
              fail(tr("Title must be 180 characters or less."));
            db.run("update revisions set title=? where event=?", [
              op.name,
              item.event,
            ]);
            db.run("update events set body=? where id=?", [
              op.name + " · v" + item.version,
              item.event,
            ]);
            const r = one(
              "select id,body from revisions where event=?",
              item.event,
            );
            db.run("delete from chunks where source=?", [r.id]);
            index(item.chat, r.id, r.body, op.name);
          } else
            db.run("update drive_items set name=? where owner=? and id=?", [
              op.name,
              owner,
              id,
            ]);
        } else if (op.action === "star") {
          db.run("update drive_items set starred=? where owner=? and id=?", [
            Number(op.starred),
            owner,
            id,
          ]);
        } else if (op.action === "tags") {
          const tags = new Map<string, string>(
            item.tags.map((v: string) => [v.toLowerCase(), v]),
          );
          for (const tag of op.remove) tags.delete(tag.toLowerCase());
          for (const tag of op.add) tags.set(tag.toLowerCase(), tag);
          if (tags.size > 32) fail(tr("Use up to 32 tags per item."));
          db.run("update drive_items set tags=? where owner=? and id=?", [
            JSON.stringify([...tags.values()]),
            owner,
            id,
          ]);
        } else {
          if (item.kind === "folder") {
            const dest = one(
              "select parent from drive_items where owner=? and id=?",
              owner,
              id,
            ).parent;
            for (const child of all(
              "select id,name from drive_items where owner=? and parent=? and chat is null",
              owner,
              id,
            )) {
              if (selected.has(child.id)) continue;
              let title = child.name,
                n = 1;
              while (
                one(
                  "select 1 from drive_items where owner=? and parent is ? and chat is null and name=? collate nocase and id<>?",
                  owner,
                  dest,
                  title,
                  id,
                )
              )
                title = child.name.slice(0, 205) + " (" + ++n + ")";
              db.run(
                "update drive_items set name=?,parent=? where owner=? and id=?",
                [title, dest, owner, child.id],
              );
            }
            db.run(
              "update drive_items set parent=? where owner=? and parent=?",
              [dest, owner, id],
            );
          } else if(item.mediaId){
            for(const job of all("select id,status from video_jobs where owner=? and artifact=?",owner,id)){
              if(!["done","failed"].includes(job.status)||one("select 1 from video_jobs where owner=? and status not in ('done','failed') and instr(settings,?)>0",owner,job.id))fail(tr("Wait for the response"));
              detachMedia(owner,job.id);
              mediaFiles.push("data/"+job.id+(item.kind==="music"?".mp3":".mp4"));
            }
          } else if(item.kind==="style"){
            db.run("delete from style_presets where owner=? and id=?",[owner,id]);
          } else if(item.kind==="knowledge"){
            db.run("delete from knowledge where owner=? and id=?",[owner,id]);
          } else if (item.kind === "persona") {
            db.run("delete from personas where id=? and owner=?",[id,owner]);
          } else if (item.kind === "image") {
            if (
              one(
                "select 1 from events where parent=? and status in ('running','queued')",
                id,
              )
            )
              fail(tr("Wait or cancel the edit before deleting this image."));
            db.run("update events set parent=null where parent=?", [id]);
            db.run(
              `update events set
                status=case when role!='assistant' or status in ('artifact','superseded') then status
                  when json_valid(task) and json_extract(task,'$.variationRoot') is not null then 'artifact'
                  else 'artifact_deleted' end,
                body=case when role='assistant' then ? else body end,
                image=null,task=case when role!='assistant' then task end where image=?`,
              [tr("Artifact deleted"), id],
            );
            db.run("delete from assets where id=?", [id]);
            files.push(id);
          } else if (item.kind === "file") {
            db.run("delete from chunks where source=?", [id]);
            db.run("delete from uploads where id=?", [id]);
          } else {
            db.run(
              "delete from chunks where source in (select id from revisions where doc=?)",
              [id],
            );
            db.run(
              "update events set status=case when status in ('artifact','superseded') then status else 'artifact_deleted' end,body=? where id in (select event from revisions where doc=?)",
              [tr("Artifact deleted"), id],
            );
            db.run("delete from revisions where doc=?", [id]);
          }
          db.run("delete from drive_items where owner=? and id=?", [owner, id]);
        }
      }
      return { ok: true };
    })();
    for(const path of mediaFiles)rmSync(path,{force:true});
    for (const id of files) rmSync(file(id), { force: true });
    return result;
  } catch (e) {
    return new Response(
      e instanceof Error ? e.message : tr("Operation unavailable."),
      { status: 409 },
    );
  }
}
