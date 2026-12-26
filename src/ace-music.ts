import { z } from "zod";

export const musicSpec = z.object({
  prompt: z.string().trim().min(1).max(1500),
  lyrics: z.string().trim().max(5000).optional(),
  seconds: z.number().int().min(10).max(240).optional(),
  seed: z.number().int().min(0).max(4294967295).optional(),
});
export function musicGraph(id: string, input: z.infer<typeof musicSpec>) {
  const { prompt, lyrics, seconds = 30, seed = 0 } = musicSpec.parse(input);
  const node = (class_type: string, inputs: Record<string, unknown>) => ({
    class_type,
    inputs,
  });
  return {
    1: node("CheckpointLoaderSimple", {
      ckpt_name:
        process.env.ACE_MUSIC_MODEL ||
        "ace_music_v1_flash_int8_convrot.safetensors",
    }),
    3: node("TextEncodeAceMusicFlash", {
      clip: ["1", 1],
      caption: lyrics ? prompt : prompt + ", instrumental, no vocals",
      lyrics: lyrics || "",
      duration: seconds,
      seed,
      use_abc: false,
    }),
    4: node("ConditioningZeroOut", { conditioning: ["3", 0] }),
    5: node("EmptyAceMusicFlashLatentAudio", {
      seconds: ["3", 1],
      batch_size: 1,
    }),
    6: node("KSampler", {
      model: ["1", 0],
      positive: ["3", 0],
      negative: ["4", 0],
      latent_image: ["5", 0],
      seed,
      steps: 15,
      cfg: 1,
      sampler_name: "ab3",
      scheduler: "simple",
      denoise: 1,
    }),
    7: node("VAEDecodeAudio", { samples: ["6", 0], vae: ["1", 2] }),
    14: node("SaveAudioMP3", {
      audio: ["7", 0],
      filename_prefix: "audio/forma-" + id,
      quality: "320k",
    }),
  };
}
