import { all, db, one, owned } from "./store";
import { canLearn, rememberDecision } from "./memory";
import { drive } from "./drive";
import { canReference } from "./reference-store";
import {
  activeAnswers,
  answersSchema,
  describeAnswers,
  modes,
  readForm,
  responseSchema,
  validAnswers,
  type Autonomy,
  type Decision,
} from "./questions";
import { tr } from "./i18n";

db.exec(
  "create table if not exists agent_preferences(owner text primary key,autonomy text not null)",
);
export function autonomy(owner: string): Autonomy {
  return (
    one("select autonomy from agent_preferences where owner=?", owner)
      ?.autonomy ?? "balanced"
  );
}
export function setAutonomy(owner: string, mode: Autonomy) {
  if (!modes.includes(mode)) return new Response(null, { status: 400 });
  db.run("insert or replace into agent_preferences values(?,?)", [owner, mode]);
  return { mode };
}
export function questionArtifacts(owner: string) {
  const media = all(
    "select id,kind,substr(prompt,1,100) name,prompt preview from video_jobs where owner=? and status='done'",
    owner,
  );
  return [...drive(owner).filter((item) => item.kind !== "folder"&&!item.mediaId), ...media];
}
function lookup(owner: string, id: string) {
  return one(
    "select e.* from events e join chats c on c.id=e.chat where c.owner=? and e.id=? and e.role='assistant' and e.status='choices' and (c.expires is null or c.expires>?)",
    owner,
    id,
    Date.now(),
  );
}
export function questionState(owner: string, id: string, raw?: unknown) {
  const row = lookup(owner, id);
  if (!row) return new Response(null, { status: 404 });
  const state = JSON.parse(row.task || "{}");
  if (raw !== undefined) {
    const parsed = answersSchema.safeParse(raw);
    if (!parsed.success) return new Response(null, { status: 400 });
    state.draft = parsed.data;
    db.run("update events set task=? where id=?", [JSON.stringify(state), id]);
  }
  return {
    ...state,
    canLearn: canLearn(owner, row.chat),
    project: !!owned(row.chat, owner)?.project,
  };
}
export function resumeDecision(owner: string, chat: string, raw: string) {
  const input = responseSchema.parse(JSON.parse(raw));
  const row = lookup(owner, input.id);
  const thread = owned(chat, owner);
  if (!thread || row?.chat !== chat) throw Error();
  const form = readForm(row.body);
  const source = one(
    "select body,task,image from events where id=? and chat=? and role='user'",
    form.source ?? "",
    chat,
  );
  if (!source) throw Error();
  const task = JSON.parse(source.task || "{}");
  const answers = input.delegate ? {} : activeAnswers(form, input.answers);
  if (!input.delegate && !validAnswers(form, answers)) throw Error();
  const refs: string[] = [],
    names: Record<string, string> = {},
    context: string[] = [];
  for (const q of form.questions) {
    const value = answers[q.id]?.[0];
    if (!value) continue;
    for (const o of q.options ?? [])
      if (o.image && answers[q.id].includes(o.label)) refs.push(o.image);
    if (q.type === "upload") {
      refs.push(value);
      names[value] = tr("Image");
    }
    if (q.type === "artifact") {
      const item = questionArtifacts(owner).find(
        (i) => i.id === value || i.imageVersions?.includes(value),
      );
      if (!item || item.kind === "folder") throw Error();
      names[value] = item.name;
      if (item.kind === "image") refs.push(value);
      context.push(
        JSON.stringify({
          id: value,
          name: item.name,
          kind: item.kind,
          version: item.imageVersions
            ? item.imageVersions.indexOf(value) + 1
            : item.version,
          preview:
            typeof item.preview === "string"
              ? item.preview.slice(0, 500)
              : undefined,
        }),
      );
    }
  }
  const ids = [
    ...new Set<string>([...(task.creation?.references ?? []), ...refs]),
  ];
  if (!canReference(owner, chat, ids)) throw Error();
  const summary = input.delegate
    ? tr("Decide for me")
    : describeAnswers(form, answers, names) || tr("Skip");
  const decision = { ...input, answers };
  if (
    (input.scope === "always" || input.scope === "project") &&
    (!canLearn(owner, chat) || (input.scope === "project" && !thread.project))
  )
    throw Error();
  const creation =
    ids.length &&
    (task.creation ||
      form.tool === "generate_image" ||
      form.tool === "render_video" ||
      /\b(?:create|generate|crie|gere|faça)\b.{0,40}\b(?:imagem|image|foto|photo|ilustração|illustration)\b/iu.test(
        source.body,
      ))
      ? { aspectRatio: "1:1", style: "auto", ...task.creation, references: ids }
      : task.creation;
  return {
    decision,
    summary,
    source,
    task,
    creation,
    refs,
    tool: form.tool,
    context: context.join("\n"),
  };
}
export function saveDecision(
  owner: string,
  chat: string,
  decision: Decision,
  summary: string,
  event: string,
) {
  db.run("update events set task=? where id=? and chat=?", [
    JSON.stringify({ decision, summary, event }),
    decision.id,
    chat,
  ]);
  db.run(
    "delete from memories where owner=? and slot like 'correction:%:choice-' || ?",
    [owner, decision.id],
  );
  if (
    !decision.delegate &&
    Object.keys(decision.answers).length &&
    ["project", "always"].includes(decision.scope)
  )
    rememberDecision(
      owner,
      chat,
      decision.id,
      summary,
      decision.scope === "project",
    );
}
export function chatDecisions(chat: string, exclude = "") {
  return all(
    "select json_extract(task,'$.summary') as summary from events where chat=? and id<>? and status='choices' and json_extract(task,'$.decision.scope')='chat' order by rowid desc limit 8",
    chat,
    exclude,
  )
    .map((r) => r.summary)
    .join("\n")
    .slice(0, 3000);
}
