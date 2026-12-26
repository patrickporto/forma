import { db, uid, one, all } from "./store";
import { z } from "zod";
import { ratios, styles, type ImageCatalog } from "./image-options";
import { profileSchema, validateProfile } from "./image-catalog";
import type { StylePreset, PresetRef } from "./style-presets";
db.exec(`create table if not exists style_presets(id text,owner text,version integer,data text not null,primary key(id,version));
create index if not exists style_owner on style_presets(owner,id,version);`);
const schema = z.object({
  id: z.string().uuid().optional(),
  version: z.int().min(0),
  shared: z.boolean(),
  parent: z.uuid().nullable().optional(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500),
  prompt: z.string().max(1500),
  keywords: z.string().max(500),
  cover: z
    .string()
    .max(180000)
    .regex(/^(?:data:image\/jpeg;base64,[A-Za-z0-9+/=]+)?$/),
  profiles: z.array(profileSchema).min(1).max(16),
  ratio: z.union([z.literal(""), z.enum(ratios)]),
  baseStyle: z.enum(Object.keys(styles) as [keyof typeof styles]),
});
function unpack(row: any): StylePreset {
  return { ...JSON.parse(row.data), id: row.id, version: row.version };
}
export function listStyles(owner: string): StylePreset[] {
  return all(
    "select * from style_presets s where owner in (?,'*') and version=(select max(version) from style_presets where id=s.id) order by owner='*',rowid desc",
    owner,
  ).map(unpack);
}
export function getStyle(owner: string, ref: PresetRef) {
  const row = one(
    "select * from style_presets where id=? and version=? and owner in (?,'*')",
    ref.id,
    ref.version,
    owner,
  );
  if (row) return unpack(row);
}
export function saveStyle(
  owner: string,
  admin: boolean,
  body: unknown,
  catalog: ImageCatalog,
) {
  const { id, version, parent, ...data } = schema.parse(body);
  if (data.shared && !admin) throw Error("Access denied");
  const scope = data.shared ? "*" : owner;
  if (new Set(data.profiles.map((p) => p.model)).size !== data.profiles.length)
    throw Error("Duplicate model");
  for (const profile of data.profiles) validateProfile(profile, catalog);
  return db.transaction(() => {
    const latest = id
      ? one(
          "select max(version) v from style_presets where id=? and owner=?",
          id,
          scope,
        )?.v
      : 0;
    if (latest !== version)
      throw Error("Style changed or unavailable. Reopen the latest version.");
    const key = id ?? uid();
    if (!id && !data.shared) {
      if (
        parent &&
        !one(
          "select 1 from drive_items where owner=? and id=? and chat is null",
          owner,
          parent,
        )
      )
        throw Error("Folder unavailable");
      db.run(
        "insert into drive_items(owner,id,chat,parent) values(?,?,'style',?)",
        [owner, key, parent ?? null],
      );
    }
    db.run("insert into style_presets values(?,?,?,?)", [
      key,
      scope,
      version + 1,
      JSON.stringify(data),
    ]);
    return { ...data, id: key, version: version + 1 };
  })();
}
