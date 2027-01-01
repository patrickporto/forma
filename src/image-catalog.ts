import { config } from "./instance";
import type { ImageCatalog, ImageProfile } from "./image-options";
import { tr } from "./i18n";
import { z } from "zod";
export const profileSchema = z.object({
  model: z.string().min(1).max(512),
  loras: z
    .array(
      z.object({
        name: z.string().min(1).max(512),
        strength: z.number().min(-2).max(2),
      }),
    )
    .max(4),
});
export function discover(
  nodes: Record<string, any>,
  checkpoint = "",
): ImageCatalog {
  function names(node: string, key: string): string[] {
    const values = nodes[node]?.input?.required?.[key];
    const list = Array.isArray(values?.[0]) ? values[0] : values?.[1]?.options;
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  }
  const weights = names("UNETLoader", "unet_name"),
    encoders = names("CLIPLoader", "clip_name"),
    vaes = names("VAELoader", "vae_name");
  const loras = names("LoraLoaderModelOnly", "lora_name").filter(
    (n) => !/(controlnet|openpose|native-alpha|lightning|2511)/i.test(n),
  );
  const editWeight = (mode: string) =>
    ["", "_r128", "_r64"]
      .map((rank) =>
        loras.find(
          (name) =>
            name.split(/[\\/]/).pop() ===
            `krea2_${mode}_edit_v2${rank}.safetensors`,
        ),
      )
      .find(Boolean);
  const general = editWeight("general"),
    identity = editWeight("identity");
  const supportsEdit =
    (general || identity) &&
    nodes.Krea2EditModelPatch?.input?.optional?.ref_position &&
    nodes.Krea2EditGroundedEncode?.input?.optional?.image_b &&
    nodes.ImageScaleToTotalPixels?.input?.required?.resolution_steps &&
    nodes.GetImageSize &&
    nodes.EmptySD3LatentImage;
  const models: ImageCatalog["models"] = [];
  if (checkpoint)
    models.push({
      id: checkpoint,
      label: "SDXL",
      family: "sdxl",
      loras: loras.filter((n) => /sdxl/i.test(n)),
    });
  for (const id of weights) {
    const qwen =
      /qwen[-_ ]?image[-_ ]?2[._]1/i.test(id) && !/(turbo|edit)/i.test(id);
    const krea = /krea[-_ ]?2[-_ ]?turbo/i.test(id);
    if (!qwen && !krea) continue;
    if (
      !encoders.includes(
        qwen
          ? "qwen3vl_8b_nvfp4_heretic.safetensors"
          : "qwen3-vl-4b-heretic_nvfp4.safetensors",
      ) ||
      !vaes.includes(
        qwen
          ? "qwen_image_2.1_vae_bf16.safetensors"
          : "qwen_image_vae.safetensors",
      ) ||
      (qwen && !nodes.TextEncodeQwenImage21)
    )
      continue;
    const precision = id.match(/(fp8|int8|bf16|fp16)/i)?.[1]?.toUpperCase();
    models.push({
      id,
      label:
        (qwen ? "Qwen Image 2.1" : "Krea 2 Turbo") +
        (precision ? " · " + precision : ""),
      ...(krea && supportsEdit ? { kreaEdit: { general, identity } } : {}),
      family: qwen ? "qwen" : "krea2",
      loras: loras.filter((n) =>
        qwen
          ? /qwen[-_ ]?2[._]1/i.test(n) && !/qwen3vl/i.test(n)
          : /krea/i.test(n) && !/krea2_(general|identity)_edit_v2/i.test(n),
      ),
    });
  }
  models.sort(
    (a, b) =>
      Number(b.family === "sdxl") - Number(a.family === "sdxl") ||
      Number(a.family === "krea2") - Number(b.family === "krea2"),
  );
  return {
    models,
    studio: {
      sam:
        nodes.SAM3_Detect &&
        names("CheckpointLoaderSimple", "ckpt_name").find((n) =>
          /sam3/i.test(n),
        ),
      background:
        nodes.RemoveBackground &&
        names("LoadBackgroundRemovalModel", "bg_removal_name")[0],
      ideogram:
        nodes.Ideogram4Scheduler &&
        encoders.includes("qwen3vl_8b_nvfp4_heretic.safetensors") &&
        vaes.includes("flux2-vae.safetensors")
          ? weights.find((n) => /ideogram.*4[._]6/i.test(n))
          : undefined,
      control:
        checkpoint && nodes.Canny && nodes.ControlNetApplyAdvanced
          ? names("ControlNetLoader", "control_net_name").find(
              (n) => /canny/i.test(n) && /xl/i.test(n),
            )
          : undefined,
      adapter:
        checkpoint &&
        nodes.IPAdapter &&
        names("CLIPVisionLoader", "clip_name").length
          ? names("IPAdapterUnifiedLoader", "preset").find((n) =>
              /^STANDARD/i.test(n),
            )
          : undefined,
    },
    upscalers: nodes.ImageUpscaleWithModel
      ? names("UpscaleModelLoader", "model_name")
      : [],
  };
}
let cache:
  | { config: typeof config; expires: number; result: Promise<ImageCatalog> }
  | undefined;
export function catalog() {
  if (cache && cache.config === config && cache.expires > Date.now())
    return cache.result;
  const instance = config;
  const result = fetch(instance.comfyUrl + "/object_info", {
    redirect: "error",
    headers: instance.comfyKey
      ? { Authorization: "Bearer " + instance.comfyKey }
      : {},
    signal: AbortSignal.timeout(45000),
  })
    .then(async (res) => {
      if (!res.ok) throw Error("ComfyUI " + res.status);
      const list = discover(
        (await res.json()) as Record<string, any>,
        instance.checkpoint,
      );
      if (cache?.result === result) cache.expires = Date.now() + 120000;
      return list;
    })
    .catch(() => {
      if (cache?.result === result) cache = undefined;
      throw Error(tr("Could not load ComfyUI models."));
    });
  cache = { config: instance, expires: Infinity, result };
  return result;
}
export function validateProfile(profile: ImageProfile, list: ImageCatalog) {
  const model = list.models.find((m) => m.id === profile.model);
  if (
    !model ||
    new Set(profile.loras.map((x) => x.name)).size !== profile.loras.length ||
    profile.loras.some((l) => !model.loras.includes(l.name))
  )
    throw Error(tr("Model or LoRA unavailable. Review your image settings."));
  return model;
}
