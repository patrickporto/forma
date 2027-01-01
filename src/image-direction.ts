import type { Task } from "./images";
import type { ImageCatalog } from "./image-options";

export const artDirector = `When an image is requested, write a concise visual brief in English. Preserve names, counts, exact lettering, accents, brand colors and LoRA trigger words verbatim. For creation describe the subject doing something in a concrete setting, then use direction.composition for viewpoint, scale and space, direction.lighting for direction, color and material response. Choose details grounded in the request, not generic quality tags. For a visual identity use a distinctive silhouette, one dominant hue and intentional color intersections. For text give exact quoted copy, placement and legibility. Do not invent labels. For edits specify the requested change, location and resulting appearance; put unchanged anchors in direction.preserve and describe the positive target scene in direction.result for diffusion models. Do not restyle unrelated content. Use the supplied imageId or requested version, inpaint_image for masks and outpaint_image for aspect ratio changes.`;

export type ArtDirection = {
  composition?: string;
  lighting?: string;
  preserve?: string;
  result?: string;
};
type Family = ImageCatalog["models"][number]["family"];
function sentence(value: string) {
  const text = value.trim();
  return /[.!?。！？]$/.test(text) ? text : text + ".";
}
export function imagePrompt(
  task: Task,
  family: Family,
  width: number,
  height: number,
) {
  if (task.op === "upscale_image") return task.prompt;
  const generation = task.op === "generate_image";
  const frame =
    width === height ? "square" : width > height ? "landscape" : "vertical";
  const direction = task.direction ?? {};
  const target =
    family === "sdxl" && !generation && direction.result?.trim()
      ? direction.result
      : task.prompt;
  const parts = [target, direction.composition, direction.lighting]
    .map((s) => s?.trim())
    .filter((s): s is string => !!s);
  const details = [...new Set(parts)];
  if (family === "sdxl") {
    // Put the requested subject first for CLIP. Keep literal text and weighted phrases intact.
    if (generation) details.push(frame + " composition");
    if (task.op === "inpaint_image")
      details.push("seamless local texture, matching edge lighting");
    if (task.op === "outpaint_image")
      details.push("continuous background, matching perspective and horizon");

    return details.join(", ");
  }
  const scene = details.map(sentence).join(" ");
  if (family === "krea2" && generation)
    return (
      scene +
      " " +
      sentence("Compose for a " + frame + " frame with a clear focal point")
    );
  if (generation)
    return (
      scene +
      " " +
      sentence(
        "Arrange the scene within a " +
          frame +
          " frame, keeping essential details inside the edges",
      )
    );
  const area =
    task.op === "inpaint_image"
      ? "Change only the masked area. Match texture, light and edges at its boundary."
      : task.op === "outpaint_image"
        ? "Extend the scene into the new margins. Continue perspective and light without moving or duplicating the original subject."
        : "Apply this change to the reference image.";
  const keep = direction.preserve
    ? "Keep unchanged: " + sentence(direction.preserve)
    : "Keep all details outside the requested change intact.";
  return [area, scene, keep].join(" ");
}
