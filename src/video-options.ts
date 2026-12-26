import { z } from "zod";
export const moves = [
  "Static",
  "Pan",
  "Tilt",
  "Zoom",
  "Dolly in",
  "Dolly out",
  "Orbit",
  "Tracking",
  "Handheld",
  "Drone",
  "Rack focus",
] as const;
export const videoOptions = z.object({
  mode: z
    .enum(["reference", "frames", "extend", "upscale", "segment", "retime"])
    .default("reference"),
  quality: z.enum(["Draft", "Balanced", "Final"]).default("Balanced"),
  model: z.string().max(250).optional(),
  width: z.number().int().min(320).max(1536).multipleOf(32).optional(),
  height: z.number().int().min(320).max(1536).multipleOf(32).optional(),
  seed: z.number().int().min(0).max(4294967295).optional(),
  priority: z.number().int().min(0).max(2).default(1),
  camera: z.enum(moves).optional(),
  direction: z
    .enum(["left", "right", "up", "down", "forward", "backward"])
    .optional(),
  speed: z.enum(["slow", "normal", "fast"]).default("normal"),
  intensity: z.number().min(0).max(100).default(50),
  audio: z.boolean().default(false),
  sound: z.string().max(400).default(""),
  loras: z
    .array(
      z.object({
        name: z.string().min(1).max(250),
        strength: z.number().min(-2).max(2),
      }),
    )
    .max(4)
    .default([]),
  fast: z.boolean().default(false),
  windows: z.boolean().default(false),
  latent: z.boolean().default(false),
  object: z.string().trim().max(120).default(""),
  start: z.number().min(0).max(3600).default(0),
  control: z.string().max(250).optional(),
  spatial: z.string().max(250).optional(),
});
export type VideoOptions = z.infer<typeof videoOptions>;
export function dimensions(portrait: boolean, o: VideoOptions) {
  const [w, h] =
    o.quality === "Draft"
      ? [576, 320]
      : o.quality === "Final"
        ? [1344, 768]
        : [832, 480];
  return {
    width: o.width ?? (portrait ? h : w),
    height: o.height ?? (portrait ? w : h),
  };
}
export function directVideo(prompt: string, o: VideoOptions) {
  return [
    prompt,
    o.camera &&
      "Camera: " +
        o.camera +
        " " +
        (o.direction || "") +
        ", " +
        o.speed +
        ", intensity " +
        o.intensity +
        "%.",
    o.audio &&
      "Synchronized dialogue and natural ambient sound only, no music. " +
        o.sound,
  ]
    .filter(Boolean)
    .join("\n");
}
