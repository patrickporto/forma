import { z } from "zod";

export const musicSpec = z.object({
  prompt: z.string().trim().min(1).max(1500),
  lyrics: z.string().trim().max(5000).optional(),
  seconds: z.number().int().min(10).max(240).optional(),
  seed: z.number().int().min(0).max(4294967295).optional(),
});
export function aceCheckpoint() {
  return (
    process.env.ACE_MUSIC_MODEL || "ace_music_v1_flash_int8_convrot.safetensors"
  );
}
export const bridgeNode = "YuE2EncodeAceMusicFlashAudioCodes";
export const defaultYuE2 = "yue2_3b_int8_convrot.safetensors";

export function chooseRenderer(
  info: Record<string, any>,
  mode = "auto",
  checkpoint = defaultYuE2,
) {
  if (mode === "ace") return;
  if (mode !== "auto" && mode !== "yue2")
    throw Error("MUSIC_RENDERER must be auto, ace or yue2.");
  const spec = info.CheckpointLoaderSimple?.input?.required?.ckpt_name;
  const names: unknown[] = Array.isArray(spec?.[0])
    ? spec[0]
    : (spec?.[1]?.options ?? []);
  const ready =
    info[bridgeNode] &&
    info.EmptyYuE2LatentAudio &&
    Array.isArray(names) &&
    names.includes(checkpoint);
  if (ready) return checkpoint;
  if (mode === "yue2")
    throw Error(
      "YuE2 unavailable. Check the ComfyUI audio codes node and checkpoint.",
    );
}

export function musicGraph(
  id: string,
  input: z.infer<typeof musicSpec>,
  yue2?: string,
) {
  const { prompt, lyrics, seconds = 30, seed = 0 } = musicSpec.parse(input);
  const node = (class_type: string, inputs: Record<string, unknown>) => ({
    class_type,
    inputs,
  });
  const caption = lyrics ? prompt : prompt + ", instrumental, no vocals";
  const conditioning = yue2 ? "9" : "3";
  const renderer = yue2 ? "8" : "1";
  return {
    ...(yue2
      ? {
          8: node("CheckpointLoaderSimple", { ckpt_name: yue2 }),
          9: node(bridgeNode, {
            clip: ["8", 1],
            conditioning: ["3", 0],
            style: caption,
            lyrics: lyrics || "",
          }),
        }
      : {}),
    1: node("CheckpointLoaderSimple", {
      ckpt_name: aceCheckpoint(),
    }),
    3: node("TextEncodeAceMusicFlash", {
      clip: ["1", 1],
      caption,
      lyrics: lyrics || "",
      duration: seconds,
      seed,
      use_abc: false,
    }),
    4: node("ConditioningZeroOut", { conditioning: [conditioning, 0] }),
    5: node(yue2 ? "EmptyYuE2LatentAudio" : "EmptyAceMusicFlashLatentAudio", {
      seconds: [conditioning, 1],
      batch_size: 1,
    }),
    6: node("KSampler", {
      model: [renderer, 0],
      positive: [conditioning, 0],
      negative: ["4", 0],
      latent_image: ["5", 0],
      seed,
      steps: yue2 ? 32 : 15,
      cfg: 1,
      sampler_name: yue2 ? "dpm_2" : "ab3",
      scheduler: yue2 ? "sgm_uniform" : "simple",
      denoise: 1,
    }),
    7: node("VAEDecodeAudio", { samples: ["6", 0], vae: [renderer, 2] }),
    14: node("SaveAudioMP3", {
      audio: ["7", 0],
      filename_prefix: "audio/forma-" + id,
      quality: "320k",
    }),
  };
}

export function musicStage(node: string) {
  switch (node) {
    case "3":
      return "codes";
    case "9":
      return "conditioning";
    case "6":
      return "sampling";
    case "7":
    case "14":
      return "encoding";
  }
}
