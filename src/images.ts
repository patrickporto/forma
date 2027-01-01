import {referencePrompt} from "./artifact-references";
import { upscaleSize } from "./image-options";
import { studioGraph, guideGraph } from "./studio-graphs";
import { imagePrompt, type ArtDirection } from "./image-direction";
import { catalog, validateProfile } from "./image-catalog";
import type { ImageProfile, ImageCatalog } from "./image-options";
import { tr } from "./i18n";
import { v7 } from "uuid";
import sharp from "sharp";
import { config } from "./instance";
export const operations = [
  "generate_image",
  "edit_image",
  "inpaint_image",
  "outpaint_image",
  "upscale_image",
] as const;
export type Task = {
  presets?: {id:string;version:number;name:string}[];
  intensity?:number;
  op: (typeof operations)[number];
  prompt: string;
  direction?: ArtDirection;
  imageId?: string;
  maskId?: string;
  aspectRatio?: string;
  profile?: ImageProfile;
  temporaryExport?: boolean;
  upscale?: { model: string; scale: 2 | 4 | 8 | 3840 | 7680 };
  batchId?: string;
  variationRoot?: string;
  executedModel?: string;
  renderMs?: number;
  seed?: number;
  references?: string[];
  bindings?: import("./artifact-references").ReferenceBinding[];
  referenceMode?: "structure" | "style";
  guide?: "structure" | "style";
  strength?: number;
  selection?: {
    threshold?: number;
    mode: "foreground" | "object";
    label?: string;
    x?: number;
    y?: number;
  };
  margins?: { left: number; right: number; top: number; bottom: number };
  plate?: boolean;
  cutout?: boolean;
  composite?: {
    foreground: string;
    x: number;
    y: number;
    opacity: number;
    scale: number;
    hideBackground: boolean;
  };
};
type Tracking = {
  progress?: (value: number, max: number) => void;
  remoteId?: string;
  submitted: (id: string, model?: string) => void;
};
export interface ImageProvider {
  capabilities(): readonly string[];
  run(task: Task, signal: AbortSignal, tracking: Tracking): Promise<Buffer>;
}
export const file = (id: string) => "data/" + id + ".png";
export async function prepare(task: Task) {
  const [rw, rh] = (task.aspectRatio || "1:1").split(":").map(Number);
  let width = Math.round(Math.sqrt(rw / rh) * 64) * 16,
    height = Math.round(Math.sqrt(rh / rw) * 64) * 16;
  if (!task.imageId) return { width, height };
  const source = file(task.imageId);
  let image = await sharp(source).png().toBuffer();
  if (task.selection || task.plate) {
    const m = await sharp(image).metadata();
    if (task.selection) return { image, width: m.width, height: m.height };
    const factor = Math.sqrt(1048576 / (m.width * m.height));
    return {
      image,
      width: Math.max(256, Math.round((m.width * factor) / 16) * 16),
      height: Math.max(256, Math.round((m.height * factor) / 16) * 16),
    };
  }
  if (task.op === "upscale_image") {
    const meta = await sharp(image).metadata(),
      scale = task.upscale?.scale ?? 2;
    const size = upscaleSize(meta.width, meta.height, scale);
    width = size.width;
    height = size.height;
    if (!size.valid)
      throw Error(tr("Output too large. Choose a smaller image or scale."));
  }
  if (task.op === "outpaint_image" && task.margins) {
    const meta = await sharp(image).metadata(),
      { left, right, top, bottom } = task.margins;
    width = meta.width + left + right;
    height = meta.height + top + bottom;
    if (width * height > 33554432 || Math.max(width, height) > 16384)
      throw Error(tr("Output too large. Choose a smaller image or scale."));
    image = await sharp(image)
      .ensureAlpha()
      .extend({ left, right, top, bottom, background: "#0000" })
      .png()
      .toBuffer();
  } else if (task.op === "outpaint_image") {
    const inner = await sharp(source)
      .resize(width, height, { fit: "inside" })
      .png()
      .toBuffer();
    image = await sharp({
      create: { width, height, channels: 4, background: "#0000" },
    })
      .composite([{ input: inner }])
      .png()
      .toBuffer();
  } else if (task.op === "inpaint_image") {
    const meta = await sharp(source).metadata();
    const mask = await sharp(file(task.maskId!))
      .resize(meta.width, meta.height, { fit: "fill" })
      .extractChannel("alpha")
      .negate()
      .raw()
      .toBuffer();
    const pixels = await sharp(source)
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (let i = 0; i < mask.length; i++)
      pixels[4 * i + 3] = mask[i] < 200 ? 0 : 255;
    image = await sharp(pixels, {
      raw: { width: meta.width, height: meta.height, channels: 4 },
    })
      .png()
      .toBuffer();
  }
  return { width, height, image };
}
// Feather inward only. A blurred mask on its own would modify unselected pixels.
export async function blendInpaint(
  source: string,
  mask: string,
  result: Buffer,
) {
  const {
    data: original,
    info: { width, height },
  } = await sharp(source)
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const alpha = await sharp(mask)
    .resize(width, height, { fit: "fill" })
    .extractChannel("alpha")
    .raw()
    .toBuffer();
  const edited = await sharp(result)
    .resize(width, height, { fit: "fill" })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer();
  const sigma = Math.max(0.3, Math.min(8, Math.min(width, height) / 120));
  const blurred = await sharp(alpha, { raw: { width, height, channels: 1 } })
    .blur(sigma)
    .greyscale()
    .raw()
    .toBuffer();
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] <= 55) continue;
    const edge = Math.min(1, Math.max(0, (blurred[i] - 128) / 120));
    const weight =
      (alpha[i] / 255) * (0.15 + 0.85 * edge * edge * (3 - 2 * edge));
    for (let c = 0; c < 3; c++) {
      const j = i * 4 + c;
      original[j] = Math.round(
        original[j] + weight * (edited[i * 3 + c] - original[j]),
      );
    }
  }
  return sharp(original, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}
export class Comfy implements ImageProvider {
  capabilities() {
    return operations;
  }
  async run(task: Task, signal: AbortSignal, tracking: Tracking) {
    const { comfyUrl: base, comfyKey, checkpoint } = config;
    const auth: Record<string, string> = comfyKey
      ? { Authorization: "Bearer " + comfyKey }
      : {};
    async function request(path: string, init?: RequestInit) {
      const res = await fetch(base + path, {
        ...init,
        headers: { ...auth, ...init?.headers },
        redirect: "error",
        signal,
      });
      if (!res.ok)
        throw Error(
          "ComfyUI " + res.status + " " + (await res.text()).slice(0, 300),
        );
      return res;
    }
    if (task.cutout || task.composite) return compose(task);
    const { width, height, image } = await prepare(task);
    async function upload(image: Buffer): Promise<string> {
      const form = new FormData();
      form.append("image", new Blob([new Uint8Array(image)]), v7() + ".png");
      return (
        (await (
          await request("/upload/image", { method: "POST", body: form })
        ).json()) as any
      ).name;
    }
    const name = image && !tracking.remoteId ? await upload(image) : "";
    const refs: string[] = [];
    if (!tracking.remoteId)
      for (const ref of task.references ?? [])
        refs.push(
          await upload(
            await sharp(file(ref))
              .resize({
                width: 1536,
                height: 1536,
                fit: "inside",
                withoutEnlargement: true,
              })
              .png()
              .toBuffer(),
          ),
        );
    const prompt = tracking.remoteId
      ? {}
      : await workflow(
          task,
          { width, height, name, checkpoint },
          task.profile ||
            task.plate ||
            task.selection ||
            task.guide ||
            (task.op === "upscale_image" && task.upscale?.model !== "lanczos")
            ? await catalog()
            : undefined,
          refs,
        );
    const client_id = v7();
    const ws = new WebSocket(
      base.replace(/^http/, "ws") + "/ws?clientId=" + client_id,
      { headers: auth } as any,
    );
    ws.onerror = () => {};
    let wake = () => {};
    let id = tracking.remoteId;
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        const packet = JSON.parse(e.data);
        if (
          packet.type === "progress" &&
          id &&
          packet.data?.prompt_id === id &&
          packet.data.max > 0
        )
          tracking.progress?.(packet.data.value, packet.data.max);
      }
      if (typeof e.data === "string" && e.data.includes("execut")) wake();
    };
    try {
      if (!id) {
        const response = (await (
          await request("/prompt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ client_id, prompt }),
          })
        ).json()) as any;
        if (typeof response.prompt_id !== "string")
          throw Error(tr("ComfyUI returned no ID"));
        id = response.prompt_id as string;
        tracking.submitted(id, workflowModel(prompt));
      }
      signal.addEventListener(
        "abort",
        () => {
          fetch(base + "/queue", {
            method: "POST",
            headers: { ...auth, "Content-Type": "application/json" },
            redirect: "error",
            body: JSON.stringify({ delete: [id] }),
          }).catch(() => {});
        },
        { once: true },
      );
      while (true) {
        const entry = ((await (await request("/history/" + id)).json()) as any)[
          id
        ];
        if (entry) {
          const output = Object.values<any>(entry.outputs).find((o) => o.images)
            ?.images[0];
          if (!output || entry.status?.status_str === "error")
            throw Error(
              entry.status?.messages
                ?.find((m: any) => m[0] === "execution_error")?.[1]
                ?.exception_message?.slice(0, 250) ||
                tr("ComfyUI workflow failed"),
            );
          const result = Buffer.from(
            await (
              await request("/view?" + new URLSearchParams(output))
            ).arrayBuffer(),
          );
          if (task.selection) {
            const alpha = await sharp(result)
              .resize(width, height, { fit: "fill" })
              .greyscale()
              .raw()
              .toBuffer();
            if (!alpha.some((a) => a > 127)) throw Error(tr("No object found"));
            return sharp({
              create: { width, height, channels: 3, background: "#7664ff" },
            })
              .joinChannel(alpha, { raw: { width, height, channels: 1 } })
              .png()
              .toBuffer();
          }
          if (task.plate && image) {
            const m = await sharp(image).metadata();
            const mask = await sharp(file(task.maskId!))
              .resize(m.width, m.height, { fit: "fill" })
              .png()
              .toBuffer();
            const preserved = await sharp(image)
              .composite([{ input: mask, blend: "dest-out" }])
              .png()
              .toBuffer();
            return sharp(result)
              .resize(m.width, m.height, { fit: "fill" })
              .composite([{ input: preserved }])
              .png()
              .toBuffer();
          }
          if (task.op === "inpaint_image" && task.imageId && task.maskId)
            return blendInpaint(file(task.imageId), file(task.maskId), result);
          if (image && task.op === "outpaint_image") {
            const meta = await sharp(image).metadata();
            return await sharp(result)
              .resize(meta.width, meta.height, { fit: "fill" })
              .composite([{ input: image }])
              .png()
              .toBuffer();
          }
          return result;
        }
        await new Promise<void>((resolve) => {
          wake = resolve;
          setTimeout(resolve, 2000);
        });
      }
    } finally {
      ws.close();
    }
  }
}

type Node = { class_type: string; inputs: Record<string, unknown> };
export function workflowModel(graph?: Record<string, Node>) {
  for (const node of Object.values(graph ?? {})) {
    const key = (
      {
        UNETLoader: "unet_name",
        CheckpointLoaderSimple: "ckpt_name",
        UpscaleModelLoader: "model_name",
      } as Record<string, string>
    )[node.class_type];
    const name = key && node.inputs?.[key];
    if (typeof name === "string" && name) return name.split(/[\\/]/).pop();
  }
}
export async function workflow(
  task: Task,
  {
    width,
    height,
    name,
    checkpoint,
  }: { width: number; height: number; name: string; checkpoint: string },
  list?: ImageCatalog,
  refs: string[] = [],
) {
  if (task.plate || task.selection)
    return studioGraph(task, name, width, height, list);
  const profile = task.op === "upscale_image" ? undefined : task.profile;
  const model = profile && list ? validateProfile(profile, list) : undefined;
  let graph: string = task.op;
  let editLora: string | undefined, boost: number | undefined;
  if (model?.family === "krea2" && task.op === "edit_image") {
    const adapters = model.kreaEdit;
    const mode = profile?.kreaEdit?.mode ?? "auto";
    const identity =
      mode === "identity" ||
      (mode === "auto" &&
        !!adapters?.identity &&
        (!adapters.general ||
          refs.length === 1 ||
          /\b(identity|identidade|likeness|same person|mesma pessoa|mesmo rosto|same face)\b/i.test(
            task.prompt,
          )));
    editLora = identity ? adapters?.identity : adapters?.general;
    if (!editLora || !name || refs.length > 1 || (refs.length && !identity))
      throw Error(tr("Image tool unavailable"));
    boost = profile?.kreaEdit?.boost ?? (identity ? 2 : 4);
    graph = "edit_krea2";
  } else if (model?.family === "krea2") {
    if (task.op !== "generate_image") throw Error(tr("Image tool unavailable"));
    graph = "generate_krea2";
  } else if (
    task.op !== "upscale_image" &&
    (model ? model.family === "sdxl" : !!checkpoint)
  )
    graph = "sdxl/" + task.op;
  const upscaler = task.upscale?.model ?? list?.upscalers[0] ?? "lanczos";
  if (task.op === "upscale_image" && upscaler !== "lanczos") {
    if (!list?.upscalers.includes(upscaler))
      throw Error(tr("Upscaler unavailable."));
    graph = "upscale_model";
  }
  const params: Record<string, unknown> = {
    $width: width,
    $height: height,
    $image: name,
    $editLora: editLora,
    $boost: boost,
    $prompt: referencePrompt(task.bindings,task.imageId ? 1 : 0) +
      (task.referenceMode
        ? "Use reference image 1 only for " +
          (task.referenceMode === "structure"
            ? "object contours, layout and spatial composition"
            : "palette, texture and visual style, not its subjects") +
          ". Match it " +
          ((task.strength ?? 0.7) > 0.75
            ? "very closely"
            : (task.strength ?? 0.7) < 0.35
              ? "loosely"
              : "moderately") +
          ". "
        : "") +
      imagePrompt(
        task,
        model?.family ?? (checkpoint ? "sdxl" : "qwen"),
        width,
        height,
      ),
    $checkpoint: checkpoint,
    $seed: task.seed ?? Math.floor(Math.random() * 1e12),
    $upscaler: upscaler,
  };
  const prompt: Record<string, Node> = JSON.parse(
    await Bun.file("workflows/" + graph + ".json").text(),
    (_, v) =>
      typeof v === "string" && Object.hasOwn(params, v) ? params[v] : v,
  );
  if (task.temporaryExport && task.op === "upscale_image") {
    prompt["7"] = {class_type:"PreviewImage",inputs:{images:prompt["7"].inputs.images}};
  }
  if (profile && model) {
    if (model.family !== "sdxl") prompt["1"].inputs.unet_name = model.id;
    let current = "1";
    for (const [i, lora] of profile.loras.entries()) {
      const id = String(20 + i);
      prompt[id] = {
        class_type: "LoraLoaderModelOnly",
        inputs: {
          model: [current, 0],
          lora_name: lora.name,
          strength_model: lora.strength,
        },
      };
      current = id;
    }
    prompt[editLora ? "edit" : "5"].inputs.model = [current, 0];
  }
  if (editLora && refs.length) {
    prompt.subject = { class_type: "LoadImage", inputs: { image: refs[0] } };
    prompt["2"].inputs.image_b = ["subject", 0];
    Object.assign(prompt.patch.inputs, {
      source_image_b: ["subject", 0],
      ref_position: "beside (right of target)",
      ref_boost_a: 1,
    });
    return prompt;
  }
  guideGraph(prompt, task, refs, list);
  return prompt;
}

async function compose(task: Task) {
  const source = file(task.imageId!);
  const { width, height } = await sharp(source).metadata();
  const c = task.composite;
  if (!c) {
    const mask = await sharp(file(task.maskId!))
      .resize(width, height, { fit: "fill" })
      .png()
      .toBuffer();
    return sharp(source)
      .ensureAlpha()
      .composite([{ input: mask, blend: "dest-in" }])
      .png()
      .toBuffer();
  }
  const w = Math.round(width * c.scale),
    h = Math.round(height * c.scale);
  if (w * h > 33554432)
    throw Error(tr("Output too large. Choose a smaller image or scale."));
  const left = Math.round(width * c.x + (width - w) / 2),
    top = Math.round(height * c.y + (height - h) / 2);
  const extract = {
    left: Math.max(0, -left),
    top: Math.max(0, -top),
    width: Math.min(width, left + w) - Math.max(0, left),
    height: Math.min(height, top + h) - Math.max(0, top),
  };
  const base = c.hideBackground
    ? sharp({ create: { width, height, channels: 4, background: "#0000" } })
    : sharp(source);
  if (extract.width < 1 || extract.height < 1) return base.png().toBuffer();
  const mask = await sharp(file(task.maskId!))
    .resize(width, height, { fit: "fill" })
    .png()
    .toBuffer();
  const layer = await sharp(file(c.foreground))
    .resize(width, height, { fit: "fill" })
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
  const input = await sharp(layer)
    .ensureAlpha()
    .resize(w, h, { fit: "fill" })
    .extract(extract)
    .linear([1, 1, 1, c.opacity], [0, 0, 0, 0])
    .png()
    .toBuffer();
  return base
    .composite([{ input, left: Math.max(0, left), top: Math.max(0, top) }])
    .png()
    .toBuffer();
}
