import type { ImageProfile, ImageOptions } from "./image-options";
export type PresetRef = { id: string; version: number };
export type StylePreset = PresetRef & {
  shared: boolean;
  name: string;
  description: string;
  keywords: string;
  prompt: string;
  cover: string;
  profiles: ImageProfile[];
  ratio: ImageOptions["aspectRatio"] | "";
  baseStyle: ImageOptions["style"];
};
export function blend(
  items: StylePreset[],
  intensity = 1,
  model?: string,
): ImageProfile | undefined {
  if (!items.length) return;
  const compatible = items[0].profiles.find(
    (p) =>
      (!model || p.model === model) &&
      items.every((i) => i.profiles.some((v) => v.model === p.model)),
  );
  if (!compatible) return;
  const weights = new Map<string, number>();
  for (const item of items) {
    const profile = item.profiles.find((p) => p.model === compatible.model)!;
    for (const l of profile.loras)
      weights.set(
        l.name,
        (weights.get(l.name) ?? 0) + l.strength / items.length,
      );
  }
  if (weights.size > 4) return;
  return {
    model: compatible.model,
    loras: [...weights]
      .map(([name, strength]) => ({
        name,
        strength: Math.round(strength * intensity * 1000) / 1000,
      }))
      .filter((l) => l.strength !== 0),
  };
}
const normalize = (s: string) =>
  " " +
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim() +
  " ";
export function matchStyle(
  list: StylePreset[],
  text: string,
  style: ImageOptions["style"] = "auto",
) {
  if (style !== "auto") return list.find((p) => p.baseStyle === style);
  const words = normalize(text);
  return list
    .map((p) => ({
      p,
      score: p.keywords
        .split(",")
        .map(normalize)
        .reduce(
          (n, w) => n + (w.length > 2 && words.includes(w) ? w.length : 0),
          0,
        ),
    }))
    .filter((i) => i.score)
    .sort((a, b) => b.score - a.score)[0]?.p;
}
