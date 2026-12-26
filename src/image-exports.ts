import sharp from "sharp";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalog } from "./image-catalog";
import { upscaleSize } from "./image-options";
import { file, type ImageProvider, type Task } from "./images";
import { one, uid } from "./store";
import { tr } from "./i18n";

type Export = {
  owner: string;
  image: string;
  upscale: NonNullable<Task["upscale"]>;
  width: number;
  height: number;
  state: "queued" | "running" | "ready" | "failed";
  expires: number;
  controller: AbortController;
  directory?: string;
};
const jobs = new Map<string, Export>();
const allowed = (owner: string, image: string) =>
  one(
    "select 1 from assets a join chats c on c.id=a.chat where a.id=? and c.owner=? and (c.expires is null or c.expires>?)",
    image,
    owner,
    Date.now(),
  );
const missing = () => new Response(tr("Unavailable"), { status: 404 });
function remove(id: string, job: Export) {
  jobs.delete(id);
  job.controller.abort();
  if (job.directory) rmSync(job.directory, { force: true, recursive: true });
}
setInterval(() => {
  for (const [id, job] of jobs)
    if (job.expires < Date.now() || !allowed(job.owner, job.image))
      remove(id, job);
}, 30000).unref();
process.once("exit", () => {
  for (const [id, job] of jobs) remove(id, job);
});

export async function startExport(
  owner: string,
  image: string,
  upscale: Export["upscale"],
) {
  if (!allowed(owner, image)) return missing();
  const source = await sharp(file(image)).metadata();
  const { width, height, valid } = upscaleSize(
    source.width,
    source.height,
    upscale.scale,
  );
  if (!valid)
    return new Response(
      tr("Output too large. Choose a smaller image or scale."),
      { status: 400 },
    );
  if (
    upscale.model !== "lanczos" &&
    !(await catalog()).upscalers.includes(upscale.model)
  )
    return new Response(tr("Upscaler unavailable."), { status: 400 });
  if (
    jobs.size >= 32 ||
    Array.from(jobs.values()).filter(
      (j) => j.owner === owner && j.state !== "ready" && j.state !== "failed",
    ).length >= 2
  )
    return new Response(tr("Export queue is full. Try again shortly."), {
      status: 429,
    });
  const id = uid();
  jobs.set(id, {
    owner,
    image,
    upscale,
    width,
    height,
    state: "queued",
    controller: new AbortController(),
    expires: Date.now() + 1200000,
  });
  return { id };
}
export function nextExport(engine: ImageProvider) {
  for (const [id, job] of jobs) {
    if (job.state !== "queued") continue;
    job.state = "running";
    const run = async () => {
      try {
        if (!allowed(job.owner, job.image)) return remove(id, job);
        const source =
          job.upscale.model === "lanczos"
            ? file(job.image)
            : await engine.run(
                {
                  op: "upscale_image",
                  imageId: job.image,
                  prompt: "",
                  upscale: job.upscale,
                  temporaryExport: true,
                },
                AbortSignal.any([
                  job.controller.signal,
                  AbortSignal.timeout(1200000),
                ]),
                { submitted: () => {} },
              );
        if (!jobs.has(id)) return;
        job.directory = mkdtempSync(join(tmpdir(), "forma-export-"));
        await sharp(source)
          .resize(job.width, job.height, { fit: "fill" })
          .png()
          .toFile(join(job.directory, "image.png"));
        job.state = "ready";
      } catch {
        job.state = "failed";
      } finally {
        job.expires = Date.now() + 300000;
      }
    };
    return { id, controller: job.controller, run };
  }
}
export function readExport(
  owner: string,
  id: string,
  action: "status" | "download" | "cancel",
) {
  const job = jobs.get(id);
  if (
    !job ||
    job.owner !== owner ||
    job.expires < Date.now() ||
    !allowed(owner, job.image)
  )
    return missing();
  if (action === "cancel") {
    remove(id, job);
    return { ok: true };
  }
  if (action === "status") return { state: job.state };
  if (job.state !== "ready" || !job.directory) return missing();
  return new Response(Bun.file(join(job.directory, "image.png")), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="forma-' + job.width + "x" + job.height + '.png"',
    },
  });
}
