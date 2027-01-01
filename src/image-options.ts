export const ratios = ["1:1", "16:9", "9:16", "4:3", "3:4"] as const;
export const styles = {
  auto: "",
  photography: "photography, natural lighting and realistic textures",
  illustration: "editorial illustration, expressive shapes and linework",
  watercolor: "watercolor painting on textured paper",
  render3d: "stylized 3D render, soft studio lighting",
  cinematic: "cinematic film still, dramatic lighting and color grading",
  pixelArt: "pixel art, crisp pixel edges and limited palette",
};
export type ImageOptions = {
  presets?: import("./style-presets").PresetRef[];
  intensity?:number;
  count?: number;
  seed?: number;
  references?: string[];
  bindings?: import("./artifact-references").ReferenceBinding[];
  aspectRatio: (typeof ratios)[number];
  style: keyof typeof styles;
  profile?: ImageProfile;
};
export type KreaEdit = { mode: "auto" | "general" | "identity"; boost?: number };
export type ImageProfile = {
  kreaEdit?: KreaEdit;
  model: string;
  loras: { name: string; strength: number }[];
};
export type ImageCatalog = {
  models: {
    id: string;
    label: string;
    family: "krea2" | "qwen" | "sdxl";
    loras: string[];
    kreaEdit?: { general?: string; identity?: string };
  }[];
  studio?: {
    sam?: string;
    background?: string;
    ideogram?: string;
    control?: string;
    adapter?: string;
  };
  upscalers: string[];
};

export type ImageRule = {
  kreaEdit?: KreaEdit;
  model: string;
  context: string;
  loras: { name: string; strength: number; context: string }[];
};
export type ImageRouting = {
  generation: ImageRule[];
  editing: ImageRule | null;
};

export function upscaleSize(w: number, h: number, scale: number) {
  const factor = scale > 8 ? scale / Math.max(w, h) : scale;
  const width = Math.round(w * factor),
    height = Math.round(h * factor);
  return {
    width,
    height,
    valid:
      width > w &&
      height > h &&
      width * height <= 33554432 &&
      Math.max(width, height) <= 16384,
  };
}

export function downloadSizes(width: number, height: number) {
  const seen = new Set<string>();
  return ([3840, 7680, 2, 4, 8] as const)
    .flatMap((scale) => {
      const size = upscaleSize(width, height, scale);
      const key = size.width + "x" + size.height;
      if (!size.valid || seen.has(key)) return [];
      seen.add(key);
      return [
        { ...size, scale, label: scale > 8 ? scale / 960 + "K" : scale + "×" },
      ];
    })
    .sort((a, b) => a.width - b.width);
}

export function repeatModels(task: import("./images").Task, models: ImageCatalog["models"]) {
  if (task.selection || task.plate || task.cutout || task.composite || task.op === "upscale_image") return [];
  const refs = task.references?.length ?? 0;
  return models.filter(({id, family, kreaEdit}) => {
    if (id === (task.profile?.model ?? task.executedModel)) return false;
    if (task.guide) return family === "sdxl";
    if (family === "qwen") return true;
    if (family === "sdxl" || task.op === "generate_image") return !refs;
    return task.op === "edit_image" && (refs === 1 ? !!kreaEdit?.identity : !refs && !!(kreaEdit?.general || kreaEdit?.identity));
  });
}
