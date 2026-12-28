import {mediaResponse} from "./media-response";
import { spliceMusic, spliceSpec } from "./music-edit";
import {
  aceCheckpoint,
  musicStage,
  bridgeNode,
  chooseRenderer,
  musicGraph,
  musicSpec,
} from "./ace-music";
import { videoOptions } from "./video-options";
import {
  renderTimeline,
  timeline,
  execVideo,
  probe,
  type Cut,
} from "./video-export";
import { localEncoder, localEmbeddings } from "./history-encoder";
import { db, one, all, uid } from "./store";
import { config } from "./instance";
import { videoGraph } from "./h3";
import { rmSync } from "node:fs";
import { z } from "zod";
import sharp from "sharp";

import { detachMedia } from "./media-catalog";
const aborts = new Map<string, AbortController>();
const previews = new Map<string, Blob>();
const sockets = new Map<string, WebSocket>();
function watch(id: string, client: string, music: boolean) {
  if (sockets.has(id)) return;
  try {
    const ws = new WebSocket(
      config.comfyUrl.replace(/^http/, "ws") + "/ws?clientId=" + client,
      {
        headers: config.comfyKey
          ? { Authorization: "Bearer " + config.comfyKey }
          : {},
      } as any,
    );
    ws.onerror = () => {};
    sockets.set(id, ws);
    ws.binaryType = "arraybuffer";
    ws.onclose = () => sockets.delete(id);
    ws.onmessage = (e) => {
      if (typeof e.data !== "string") {
        const b = new Uint8Array(e.data as ArrayBuffer);
        if (b.length > 8 && b[3] === 1 && b.length < 3000000)
          previews.set(
            id,
            new Blob([b.slice(8)], {
              type: b[7] === 2 ? "image/png" : "image/jpeg",
            }),
          );
        return;
      }
      try {
        const { type, data } = JSON.parse(e.data);
        if (music && type === "executing") {
          const stage = musicStage(String(data.node));
          if (stage)
            db.run(
              "update video_jobs set settings=json_set(settings,'$.stage',?),progress=null where id=? and status='rendering' and remote=?",
              [stage, id, data.prompt_id],
            );
        }
        if (
          type === "progress" &&
          data.max &&
          (!music || String(data.node) === "6")
        )
          db.run(
            "update video_jobs set progress=? where id=? and status='rendering' and remote=?",
            [
              Math.min(99, Math.round((data.value * 100) / data.max)),
              id,
              data.prompt_id,
            ],
          );
      } catch {}
    };
  } catch {}
}
function release(id: string) {
  sockets.get(id)?.close();
  sockets.delete(id);
  previews.delete(id);
  aborts.delete(id);
  for (const suffix of ["", ".0", ".1", ".2", ".3", ".render.mp4"])
    rmSync(input(id) + suffix, { force: true });
}
export function previewFrame(owner: string, id: string) {
  const blob = previews.get(id);
  return blob &&
    one("select 1 from video_jobs where owner=? and id=?", owner, id)
    ? new Response(blob)
    : new Response(null, { status: 404 });
}
export async function manageVideo(owner: string, id: string, action: string) {
  const job = one("select * from video_jobs where id=? and owner=?", id, owner);
  if (!job || ["done", "failed"].includes(job.status))
    return new Response(null, { status: 404 });
  if (action === "priority")
    db.run("update video_jobs set priority=2 where id=?", [id]);
  else if (action === "cancel") {
    if (job.remote)
      try {
        const response = await request("/api/jobs/" + job.remote + "/cancel", {
          method: "POST",
        });
        if ((await response.json()).cancelled !== true)
          throw Error("Cancellation unconfirmed");
      } catch {
        return new Response("ComfyUI did not confirm cancellation", {
          status: 409,
        });
      }
    db.run(
      "update video_jobs set status='failed',error='Cancelled' where id=? and status!='done'",
      [id],
    );
    aborts.get(id)?.abort();
    release(id);
  } else return new Response(null, { status: 400 });
  return { ok: true };
}
export async function videoCapabilities() {
  try {
    const d = (await (await request("/object_info")).json()) as any;
    const options = (k: string, n: string) => {
      const a = d[k]?.input.required[n];
      return Array.isArray(a?.[0]) ? a[0] : a?.[1]?.options || [];
    };
    const h3 = (name: string) => /h3|minimax/i.test(name);
    return {
      models: options("UNETLoader", "unet_name").filter(
        (n: string) => h3(n) && !n.includes("fl2va"),
      ),
      loras: options("LoraLoaderModelOnly", "lora_name").filter(h3),
      control: options("ModelPatchLoader", "name").filter(h3),
      spatial: options("LatentUpscaleModelLoader", "model_name").filter(h3),
      sam: !!d.SAM3_VideoTrack,
      fast: !!d.MiniMaxH3FastPatch,
      latent: !!d.MiniMaxH3MotionContextSaveLatent,
      temporal: !!d.MiniMaxH3TemporalUpscaler,
    };
  } catch {
    return {};
  }
}
export function queueExport(owner: string, raw: unknown, base?: string) {
  const result = timeline.safeParse(raw);
  if (!result.success) return new Response("Invalid timeline", { status: 400 });
  if (
    (base && !ready(owner, base)) ||
    (result.data.music && !musicSource(owner, result.data.music))
  )
    return new Response(null, { status: 404 });
  for (const c of result.data.shots)
    for (const key of [c.id, c.overlay, c.voice])
      if (key && !ready(owner, key)) return new Response(null, { status: 404 });
  const id = uid();
  db.run(
    "insert into video_jobs(id,owner,prompt,portrait,parent,status,settings) values(?,?,?,?,?,'export',?)",
    [
      id,
      owner,
      "Timeline · " + result.data.size + "p",
      Number(result.data.portrait),
      base ?? result.data.shots[0].id,
      JSON.stringify(result.data),
    ],
  );
  void tick();
  return { id };
}
function ready(owner: string, id: string) {
  return one(
    "select * from video_jobs where kind='video' and id=? and owner=? and status='done'",
    id,
    owner,
  );
}
export function board(owner: string, body?: unknown) {
  if (body !== undefined) {
    if (
      !z
        .object({
          brief: z.string().max(4000),
          scenes: z
            .array(
              z.object({
                prompt: z.string().max(4000),
                frames: z.number(),
                id: z.uuid().optional(),
              }),
            )
            .max(24),
          shots: z.array(z.object({ id: z.uuid() })).max(24),
        })
        .safeParse(body).success
    )
      return new Response("Invalid board or 24 clip limit exceeded", {
        status: 400,
      });
    const raw = JSON.stringify(body);
    if (raw.length > 100000) return new Response(null, { status: 413 });
    db.run("insert or replace into video_boards values(?,?)", [owner, raw]);
  }
  return JSON.parse(
    one("select body from video_boards where owner=?", owner)?.body || "{}",
  );
}
const path = (id: string) => "data/" + id + ".mp4";
const input = (id: string) => "data/" + id + ".source";
export function mediaList(owner: string) {
  const videos = all(
    "select id,prompt,seed,portrait,frames,parent,status,error,settings,priority,progress,started,finished,event from video_jobs where kind='video' and owner=? order by rowid desc",
    owner,
  );
  const images = all(
    `select e.id,e.image,json_extract(e.task,'$.prompt') prompt,json_extract(e.task,'$.seed') seed,json_extract(e.task,'$.profile.model') model from events e join chats c on c.id=e.chat where c.owner=? and c.expires is null and e.role='assistant' and e.status='done' and e.image is not null and json_valid(e.task) and length(json_extract(e.task,'$.prompt'))>0 order by e.rowid desc`,
    owner,
  );
  const stars = all("select id from prompt_stars where owner=?", owner).map(
    (r) => r.id,
  );
  const eta = one(
    "select avg(finished-started) ms from video_jobs where kind='video' and owner=? and status='done' and remote is not null",
    owner,
  )?.ms;
  return {
    videos: videos.map((v) => ({ ...v, preview: previews.has(v.id), eta })),
    images,
    stars,
  };
}
export function star(owner: string, id: string) {
  if (
    !one(
      "select 1 from video_jobs where owner=? and id=? and status='done' union all select 1 from events e join chats c on c.id=e.chat where c.owner=? and c.expires is null and e.id=? and e.image is not null and e.status='done'",
      owner,
      id,
      owner,
      id,
    )
  )
    return new Response(null, { status: 404 });
  if (
    !db.run("delete from prompt_stars where owner=? and id=?", [owner, id])
      .changes
  )
    db.run("insert into prompt_stars values(?,?)", [owner, id]);
  return { ok: true };
}
export function musicList(owner: string, id?: string) {
  return all(
    "select id,prompt,status,settings,seed,error,progress from video_jobs where kind='music' and owner=? and (? is null or id=?) order by rowid desc",
    owner,
    id ?? null,
    id ?? null,
  ).map(({ settings, ...job }) => ({ ...job, ...JSON.parse(settings) }));
}
export function enqueueMusic(
  owner: string,
  body: unknown,
  event?: string,
  parent?: string,
) {
  if (parent && !musicSource(owner, parent))
    return new Response(null, { status: 404 });
  const parsed = (
    parent ? musicSpec.extend({ splice: spliceSpec.optional() }) : musicSpec
  ).safeParse(body);
  if (!parsed.success)
    return new Response("Invalid music settings", { status: 400 });
  const {
    prompt,
    lyrics = "",
    seconds = 30,
    seed = crypto.getRandomValues(new Uint32Array(1))[0],
  } = parsed.data;
  const id = uid();
  db.run(
    "insert into video_jobs(id,owner,kind,prompt,seed,settings,status,event,parent) values(?,?,'music',?,?,?,'text',?,?)",
    [
      id,
      owner,
      prompt,
      seed,
      JSON.stringify({
        seconds,
        lyrics,
        splice: "splice" in parsed.data ? parsed.data.splice : undefined,
      }),
      event ?? null,
      parent ?? null,
    ],
  );
  return { id };
}
const musicPath = (id: string) => "data/" + id + ".mp3";
export function videoFile(
  owner: string,
  id: string,
  kind: "music" | "video" = "video",
  range?: string | null,
) {
  return one(
    "select 1 from video_jobs where kind=? and owner=? and id=? and status='done'",
    kind,
    owner,
    id,
  )
    ? mediaResponse(Bun.file(kind === "music" ? musicPath(id) : path(id)), range)
    : new Response(null, { status: 404 });
}
export function removeVideo(
  owner: string,
  id: string,
  kind: "music" | "video" = "video",
) {
  const target = one(
    "select artifact from video_jobs where kind=? and owner=? and id=? and status in ('done','failed')",
    kind,
    owner,
    id,
  );
  if (!target) return new Response(null, { status: 404 });
  if (
    one(
      "select 1 from video_jobs where owner=? and status not in ('done','failed') and (parent=? or instr(settings,?)>0)",
      owner,
      id,
      id,
    )
  )
    return new Response("A render is using this version.", { status: 409 });
  db.transaction(() => {
    detachMedia(owner, id);
    if (
      !one(
        "select 1 from video_jobs where owner=? and artifact=?",
        owner,
        target.artifact,
      )
    )
      db.run("delete from drive_items where owner=? and id=?", [
        owner,
        target.artifact,
      ]);
  })();
  rmSync(kind === "music" ? musicPath(id) : path(id), { force: true });
  return { ok: true };
}
const schema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  frames: z.coerce.number().refine((n) => [124, 243, 362].includes(n)),
  portrait: z.enum(["0", "1"]),
  parent: z.uuid().optional(),
  source: z.instanceof(File).optional(),
  options: z.union([z.string().max(6000), videoOptions]).optional(),
  extra: z
    .union([z.instanceof(File), z.array(z.instanceof(File)).max(4)])
    .optional(),
});
export async function enqueueVideo(owner: string, body: unknown) {
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return new Response(
      "Invalid video request · " +
        parsed.error.issues.map((x) => x.path.join(".")).join(", "),
      { status: 400 },
    );
  const { prompt, frames, portrait, parent, source } = parsed.data;
  if (
    parent &&
    (source ||
      !one(
        "select 1 from video_jobs where kind='video' and id=? and owner=? and status='done'",
        parent,
        owner,
      ))
  )
    return new Response(null, { status: 404 });
  let o;
  try {
    o = videoOptions.parse(
      typeof parsed.data.options === "string"
        ? JSON.parse(parsed.data.options)
        : (parsed.data.options ?? {}),
    );
  } catch {
    return new Response("Invalid video settings", { status: 400 });
  }
  const extras = [parsed.data.extra || []].flat();
  const previous = parent && ready(owner, parent);
  if (["extend", "segment", "retime", "upscale"].includes(o.mode) && !previous)
    return new Response("Choose an existing video", { status: 400 });
  if (
    o.mode === "frames" &&
    (!source?.type.startsWith("image/") ||
      extras.length > 1 ||
      extras.some((f) => !f.type.startsWith("image/")))
  )
    return new Response("Choose first and optional last image", {
      status: 400,
    });
  if (o.object && !previous && !source?.type.startsWith("video/"))
    return new Response("Select a video to track", { status: 400 });
  if (o.mode === "retime" && !JSON.parse(previous.settings || "{}").latent)
    return new Response("Save a latent first", { status: 400 });
  if (o.mode === "segment" && previous && o.start >= previous.frames / 24)
    return new Response("Start is outside the source clip", { status: 400 });
  if (o.mode === "upscale")
    return queueExport(owner, {
      shots: [{ id: parent }],
      portrait: !!previous.portrait,
      size: "1080",
    });
  const id = uid();
  const refs: string[] = [];
  let mode = "text";
  try {
    for (const [i, f] of extras.entries()) {
      const dest = input(id) + "." + i;
      if (f.type.startsWith("image/")) {
        await sharp(await f.arrayBuffer(), { limitInputPixels: 40000000 })
          .rotate()
          .resize(1536, 1536, { fit: "inside", withoutEnlargement: true })
          .png()
          .toFile(dest);
        refs.push(".png");
      } else {
        const temp = dest + ".upload";
        try {
          await Bun.write(temp, f);
          await execVideo([
            "-protocol_whitelist",
            "file",
            "-f",
            "mov",
            "-i",
            temp,
            "-t",
            "15",
            "-an",
            "-vf",
            "fps=24,scale=832:832:force_original_aspect_ratio=decrease:force_divisible_by=2",
            "-c:v",
            "libx264",
            "-f",
            "mp4",
            dest,
          ]);
          refs.push(".mp4");
        } finally {
          rmSync(temp, { force: true });
        }
      }
    }
    if (refs.filter((x) => x === ".mp4").length > 2) throw Error();
    if (source || parent) {
      if (source && source.size > 48 * 1024 * 1024) throw Error();
      if (source?.type.startsWith("image/")) {
        await sharp(await source.arrayBuffer(), { limitInputPixels: 40000000 })
          .rotate()
          .resize(1536, 1536, { fit: "inside", withoutEnlargement: true })
          .png()
          .toFile(input(id));
        mode = "image";
      } else {
        const temp = input(id) + ".upload";
        try {
          if (source) await Bun.write(temp, source);
          const child = Bun.spawn(
            [
              "ffmpeg",
              "-nostdin",
              "-loglevel",
              "error",
              "-protocol_whitelist",
              "file",
              "-f",
              "mov",
              ...(o.mode === "extend"
                ? ["-sseof", "-2"]
                : ["-ss", String(o.start)]),
              "-i",
              parent ? path(parent) : temp,
              "-t",
              String(frames / 24),
              "-an",
              "-vf",
              "fps=24,scale=832:832:force_original_aspect_ratio=decrease:force_divisible_by=2",
              "-c:v",
              "libx264",
              "-pix_fmt",
              "yuv420p",
              "-f",
              "mp4",
              input(id),
            ],
            { stdout: "ignore", stderr: "ignore", timeout: 45000 },
          );
          if ((await child.exited) || Bun.file(input(id)).size < 1024)
            throw Error();
          mode = "video";
        } finally {
          rmSync(temp, { force: true });
        }
      }
    }
    db.run(
      "insert into video_jobs(id,owner,prompt,seed,portrait,frames,parent,status,settings,priority,refs) values(?,?,?,?,?,?,?,?,?,?,?)",
      [
        id,
        owner,
        prompt,
        o.seed ?? Math.floor(Math.random() * 2 ** 32),
        +portrait,
        frames,
        parent ?? null,
        mode,
        JSON.stringify(o),
        o.priority,
        JSON.stringify(refs),
      ],
    );
    void tick();
    return { id };
  } catch {
    release(id);
    return new Response("Choose a valid image or MP4 up to 48 MB.", {
      status: 422,
    });
  }
}
async function request(route: string, init?: RequestInit) {
  const r = await fetch(config.comfyUrl + route, {
    ...init,
    headers: {
      ...(config.comfyKey
        ? { Authorization: "Bearer " + config.comfyKey }
        : {}),
      ...init?.headers,
    },
    redirect: "error",
    signal: init?.signal ?? AbortSignal.timeout(60000),
  });
  if (!r.ok) throw Error("ComfyUI " + r.status + " · " + route.split("?")[0]);
  return r;
}
async function musicRenderer() {
  const mode = process.env.MUSIC_RENDERER || "auto";
  if (mode === "ace") return;
  const info: Record<string, unknown> = {};
  try {
    const parts = await Promise.all(
      [bridgeNode, "EmptyYuE2LatentAudio", "CheckpointLoaderSimple"].map(
        async (name) =>
          (
            await request("/object_info/" + name, {
              signal: AbortSignal.timeout(5000),
            })
          ).json(),
      ),
    );
    Object.assign(info, ...parts);
  } catch {
    // Older installations may not expose per-node metadata.
  }
  return chooseRenderer(info, mode, process.env.YUE2_MODEL || undefined);
}
let paused = () => false;
export function coordinateVideo(blocked: () => boolean) {
  paused = blocked;
}
export function renderingVideo() {
  return busy || !!one("select 1 from video_jobs where status='rendering'");
}
let busy = false;
let failures = 0;
export async function importClip(owner: string, body: unknown) {
  const file = (body as any)?.source;
  if (!(file instanceof File) || file.size > 48 * 1024 * 1024)
    return new Response("Choose an MP4 up to 48 MB", { status: 400 });
  const id = uid(),
    temp = input(id) + ".upload";
  try {
    await Bun.write(temp, file);
    await execVideo([
      "-protocol_whitelist",
      "file",
      "-f",
      "mov",
      "-i",
      temp,
      "-t",
      "600",
      "-map",
      "0:v:0",
      "-map",
      "0:a:0?",
      "-vf",
      "scale=1920:1920:force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v",
      "libx264",
      "-threads",
      "3",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      path(id),
    ]);
    const m = await probe(path(id));
    if (!m.width) throw Error();
    db.run(
      "insert into video_jobs(id,owner,prompt,status,frames,portrait,finished) values(?,?,?,'done',?,?,?)",
      [
        id,
        owner,
        file.name.slice(0, 150),
        Math.round(m.seconds * 24),
        Number(m.height > m.width),
        Date.now(),
      ],
    );
    return { id };
  } catch {
    rmSync(path(id), { force: true });
    return new Response("Could not import this MP4", { status: 422 });
  } finally {
    rmSync(temp, { force: true });
  }
}

async function tick() {
  if (busy) return;
  const job = one(
    "select * from video_jobs where status not in ('done','failed') order by remote is not null desc,priority desc,rowid limit 1",
  );
  if (!job || (!job.remote && job.status !== "export" && paused())) return;
  busy = true;
  const cancel = new AbortController();
  aborts.set(job.id, cancel);
  const checked = (key: string) => {
    if (musicSource(job.owner, key)) return musicPath(key);
    if (!ready(job.owner, key)) throw Error("Missing source clip");
    return path(key);
  };
  const music = job.kind === "music";
  const output = music ? musicPath(job.id) : path(job.id);
  const finish = async () => {
    const meta = await probe(output);
    if (music)
      db.run(
        "update video_jobs set settings=json_set(settings,'$.seconds',?) where id=?",
        [meta.seconds, job.id],
      );
    if (cancel.signal.aborted) {
      rmSync(output, { force: true });
      return;
    }
    db.run(
      "update video_jobs set status='done',frames=?,finished=?,progress=100 where id=? and status!='failed'",
      [Math.round(meta.seconds * 24), Date.now(), job.id],
    );
    release(job.id);
  };
  try {
    if (!job.started)
      db.run("update video_jobs set started=? where id=?", [
        Date.now(),
        job.id,
      ]);
    if (job.status === "export" && music) {
      const cut = audioEdit.parse(JSON.parse(job.settings));
      if (!musicSource(job.owner, job.parent))
        throw Error("Missing source track");
      const length =
        Math.min((await probe(musicPath(job.parent))).seconds, cut.end) -
        cut.start;
      if (length < 0.1) throw Error("Invalid trim range");
      const fade = Math.min(cut.fade, length / 2);
      const filters = [`volume=${cut.gain}`, `atempo=${cut.speed}`];
      if (fade)
        filters.unshift(
          `afade=t=in:d=${fade}`,
          `afade=t=out:st=${length - fade}:d=${fade}`,
        );
      await execVideo(
        [
          "-ss",
          String(cut.start),
          "-i",
          musicPath(job.parent),
          "-af",
          `atrim=duration=${length},asetpts=PTS-STARTPTS,${filters.join(",")}`,
          "-b:a",
          "320k",
          output,
        ],
        cancel.signal,
      );
      await finish();
      return;
    }
    if (job.status === "export") {
      await renderTimeline(
        job.id,
        timeline.parse(JSON.parse(job.settings)),
        checked,
        cancel.signal,
      );
      await finish();
      return;
    }
    const opts = videoOptions.parse(
      music ? {} : JSON.parse(job.settings || "{}"),
    );
    if (job.remote && job.client) watch(job.id, job.client, music);

    if (!job.remote) {
      let source;
      if (job.status !== "text") {
        const form = new FormData();
        const suffix = job.status === "image" ? ".png" : ".mp4";
        form.append(
          "image",
          new Blob([await Bun.file(input(job.id)).arrayBuffer()], {
            type: suffix === ".png" ? "image/png" : "video/mp4",
          }),
          job.id + suffix,
        );
        source = (
          (await (
            await request("/upload/image", { method: "POST", body: form })
          ).json()) as any
        ).name;
        if (!source?.endsWith(suffix)) throw Error("Reference upload failed");
      }
      const extra: string[] = [];
      for (const [i, suffix] of JSON.parse(job.refs || "[]").entries()) {
        const form = new FormData();
        form.append(
          "image",
          new Blob([await Bun.file(input(job.id) + "." + i).arrayBuffer()], {
            type: suffix === ".png" ? "image/png" : "video/mp4",
          }),
          job.id + "-" + i + suffix,
        );
        const uploaded = (await (
          await request("/upload/image", { method: "POST", body: form })
        ).json()) as any;
        extra.push(uploaded.name);
      }
      const prior = job.parent && ready(job.owner, job.parent);
      const cached = prior && JSON.parse(prior.settings || "{}").latent;
      const yue2 = music ? await musicRenderer() : undefined;
      const prompt = music
        ? musicGraph(
            job.id,
            {
              ...JSON.parse(job.settings),
              prompt: job.prompt,
              seed: job.seed,
            },
            yue2,
          )
        : videoGraph(
            job.id,
            job.prompt,
            job.portrait,
            job.frames,
            job.seed,
            source,
            opts,
            extra,
            cached ? job.parent : undefined,
          );
      const client = uid();
      watch(job.id, client, music);
      cancel.signal.throwIfAborted();
      const { prompt_id } = (await (
        await request("/prompt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt,
            client_id: client,
            extra_data: { preview_method: "auto" },
          }),
        })
      ).json()) as any;
      if (!prompt_id) throw Error("ComfyUI rejected the workflow");
      if (cancel.signal.aborted) {
        await request("/api/jobs/" + prompt_id + "/cancel", { method: "POST" });
        return;
      }
      db.run(
        "update video_jobs set client=?,remote=?,status='rendering',settings=? where id=?",
        [
          client,
          prompt_id,
          music
            ? JSON.stringify({
                ...JSON.parse(job.settings),
                renderer: yue2 ? "yue2" : "ace",
                checkpoint: yue2 ?? aceCheckpoint(),
              })
            : job.settings,
          job.id,
        ],
      );
      rmSync(input(job.id), { force: true });
      return;
    }
    const history = (await (
      await request("/history/" + job.remote)
    ).json()) as any;
    const entry = history[job.remote];
    if (!entry) {
      const q = (await (await request("/queue")).json()) as any;
      if (
        ![...q.queue_running, ...q.queue_pending].some(
          (x) => x[1] === job.remote,
        )
      ) {
        const retry = (await (
          await request("/history/" + job.remote)
        ).json()) as any;
        if (!retry[job.remote])
          throw Error("Job no longer available in ComfyUI");
      }
      failures = 0;
      return;
    }
    const out = entry.outputs?.["14"];
    const file = (out?.audio ?? out?.images ?? out?.videos ?? out?.gifs)?.[0];
    if (
      !file?.filename?.endsWith(music ? ".mp3" : ".mp4") ||
      entry.status?.status_str === "error"
    )
      throw Error(
        (music ? "ACE render failed · " : "H3 render failed · ") +
          (entry.status?.messages?.find(
            (m: any) => m[0] === "execution_error",
          )?.[1]?.node_type || (music ? "SaveAudioMP3" : "SaveVideo")),
      );
    const data = await request(
      "/view?" +
        new URLSearchParams({
          filename: file.filename,
          subfolder: file.subfolder || "",
          type: "output",
        }),
    );
    cancel.signal.throwIfAborted();
    const splice = music && JSON.parse(job.settings).splice;
    if (splice) {
      const part = input(job.id) + ".render.mp3";
      try {
        await Bun.write(part, data);
        await spliceMusic(
          musicPath(job.parent),
          part,
          output,
          spliceSpec.parse(splice),
          cancel.signal,
        );
      } finally {
        rmSync(part, { force: true });
      }
    } else if (opts.mode === "extend" || opts.mode === "segment") {
      const part = input(job.id) + ".render.mp4";
      await Bun.write(part, data);
      const meta = await probe(checked(job.parent));
      const shots: Cut[] = [];
      if (opts.mode === "extend") shots.push({ id: job.parent });
      else if (opts.start > 0.05)
        shots.push({ id: job.parent, end: opts.start });
      shots.push({ id: job.id });
      const end = opts.start + job.frames / 24;
      if (opts.mode === "segment" && meta.seconds > end + 0.05)
        shots.push({ id: job.parent, start: end });
      await renderTimeline(
        job.id,
        timeline.parse({ shots, portrait: !!job.portrait, size: "720" }),
        (k) => (k === job.id ? part : checked(k)),
        cancel.signal,
      );
    } else await Bun.write(output, data);
    failures = 0;
    await finish();
  } catch (e) {
    if (cancel.signal.aborted) return;
    if (
      job.remote &&
      ++failures < 6 &&
      (!(e instanceof Error) ||
        (!e.message.startsWith("ACE render") &&
          !e.message.startsWith("H3 render") &&
          !e.message.startsWith("Job no longer")))
    )
      return;
    failures = 0;
    rmSync(output, { force: true });
    db.run("update video_jobs set status='failed',error=? where id=?", [
      (e as Error).message.slice(0, 140),
      job.id,
    ]);
    release(job.id);
  } finally {
    busy = false;
  }
}
setInterval(tick, 5000).unref();

export async function similarPrompts(owner: string, query: string) {
  if (!localEncoder || query.trim().length < 3) return {};
  const { stars, images, videos } = mediaList(owner);
  const candidates = [
    ...images,
    ...videos.filter((v) => v.status === "done" && v.seed != null),
  ]
    .sort(
      (a, b) =>
        Number(stars.includes(b.id)) - Number(stars.includes(a.id)) ||
        b.id.localeCompare(a.id),
    )
    .slice(0, 64);
  if (!candidates.length) return {};
  try {
    const [q, ...vectors] = await localEmbeddings([
      query.slice(0, 300),
      ...candidates.map((v) => v.prompt.slice(0, 360)),
    ]);
    const view = (b: Buffer) =>
      new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
    const needle = view(q);
    return Object.fromEntries(
      vectors
        .map((v, i) => [
          candidates[i].id,
          view(v).reduce((a, x, j) => a + x * needle[j], 0),
        ])
        .filter(([, score]) => score >= 0.45),
    );
  } catch {
    return {};
  }
}

export async function videoAction(
  owner: string,
  id: string,
  action: string,
  seconds = 0,
) {
  if (!ready(owner, id)) return new Response(null, { status: 404 });
  const file = path(id);
  if (action === "frame") {
    const p = Bun.spawn(
      [
        "ffmpeg",
        "-v",
        "error",
        "-ss",
        String(Math.max(0, Number(seconds) || 0)),
        "-i",
        file,
        "-frames:v",
        "1",
        "-vf",
        "scale=768:-2",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "pipe:1",
      ],
      { stdout: "pipe", stderr: "ignore", timeout: 20000 },
    );
    const bytes = await new Response(p.stdout).arrayBuffer();
    return (await p.exited) || !bytes.byteLength
      ? new Response(null, { status: 422 })
      : new Response(bytes, { headers: { "Content-Type": "image/jpeg" } });
  }
  if (action === "captions") {
    if (!(await probe(file)).audio)
      return new Response("This clip has no audio", { status: 422 });
    const py = process.env.VIDEO_WHISPER_PYTHON || ".venv-search/bin/python";
    if (!Bun.which(py))
      return new Response("Configure VIDEO_WHISPER_PYTHON", { status: 503 });
    const p = Bun.spawn([py, import.meta.dir + "/video-whisper.py", file], {
      env: { ...process.env, HF_HUB_OFFLINE: "1", CUDA_VISIBLE_DEVICES: "" },
      stdout: "pipe",
      stderr: "ignore",
      timeout: 300000,
    });
    const result = await new Response(p.stdout).text();
    if (await p.exited)
      return new Response(
        "Local Whisper unavailable. Check model and runtime.",
        { status: 503 },
      );
    return Response.json(JSON.parse(result));
  }
  return new Response(null, { status: 400 });
}
export async function gpuStatus() {
  try {
    const s = (await (await request("/system_stats")).json()) as any;
    const q = (await (await request("/queue")).json()) as any;
    return {
      free: s.devices[0].vram_free,
      total: s.devices[0].vram_total,
      running: q.queue_running.length,
      pending: q.queue_pending.length,
    };
  } catch {
    return {};
  }
}

function musicSource(owner: string, id: string) {
  return one(
    "select * from video_jobs where owner=? and id=? and kind='music' and status='done'",
    owner,
    id,
  );
}
const audioEdit = z
  .object({
    start: z.number().min(0),
    end: z.number().positive().max(1200),
    gain: z.number().min(0).max(2),
    speed: z.number().min(0.5).max(2),
    fade: z.number().min(0).max(10),
  })
  .refine((v) => v.end - v.start >= 0.1);
export function editMusic(owner: string, parent: string, body: unknown) {
  const source = musicSource(owner, parent);
  if (!source) return new Response(null, { status: 404 });
  const parsed = audioEdit.safeParse(body);
  if (!parsed.success)
    return new Response("Check audio range", { status: 400 });
  const id = uid(),
    cut = parsed.data;
  const prior = JSON.parse(source.settings);
  db.run(
    "insert into video_jobs(id,owner,kind,prompt,seed,settings,status,parent) values(?,?,'music',?,?,?,'export',?)",
    [
      id,
      owner,
      source.prompt,
      source.seed,
      JSON.stringify({
        ...prior,
        splice: undefined,
        ...cut,
        seconds: (cut.end - cut.start) / cut.speed,
        stage: undefined,
      }),
      parent,
    ],
  );
  void tick();
  return { id };
}
