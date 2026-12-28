import { expect, test } from "bun:test";
import {
  musicGraph,
  chooseRenderer,
  bridgeNode,
  defaultYuE2,
  musicStage,
} from "./ace-music";
const capabilities = (options: unknown) => ({
  [bridgeNode]: {},
  EmptyYuE2LatentAudio: {},
  CheckpointLoaderSimple: { input: { required: { ckpt_name: options } } },
});
test("renderer discovery respects both combo formats and explicit requirements", () => {
  const info = capabilities([[defaultYuE2]]);
  expect(chooseRenderer(info)).toBe(defaultYuE2);
  expect(chooseRenderer(info, "ace")).toBeUndefined();
  expect(
    chooseRenderer(
      capabilities(["COMBO", { options: ["dir/YuE2.safetensors"] }]),
      "auto",
      "dir/YuE2.safetensors",
    ),
  ).toBe("dir/YuE2.safetensors");
  for (const missing of [
    {},
    { ...info, [bridgeNode]: null },
    { ...info, EmptyYuE2LatentAudio: null },
    capabilities([["ace.safetensors"]]),
  ]) {
    expect(chooseRenderer(missing)).toBeUndefined();
    expect(() => chooseRenderer(missing, "yue2")).toThrow("YuE2 unavailable");
  }
});
test("YuE2 renders the actual ACE codes with its own duration, model and VAE", () => {
  for (const lyrics of ["", "[Verse]\nMorning sunlight in the courtyard"]) {
    const input = { prompt: "soft jazz", seed: 123, seconds: 32, lyrics };
    const g = musicGraph("unit", input, defaultYuE2);
    expect(g[3]).toEqual(musicGraph("unit", input)[3]);
    expect(g[9]).toEqual({
      class_type: bridgeNode,
      inputs: {
        clip: ["8", 1],
        conditioning: ["3", 0],
        style: g[3].inputs.caption,
        lyrics,
      },
    });
    expect(g[4].inputs.conditioning).toEqual(["9", 0]);
    expect(g[5]).toEqual({
      class_type: "EmptyYuE2LatentAudio",
      inputs: { seconds: ["9", 1], batch_size: 1 },
    });
    expect(g[6].inputs).toMatchObject({
      model: ["8", 0],
      positive: ["9", 0],
      negative: ["4", 0],
      seed: 123,
      steps: 32,
      cfg: 1,
      sampler_name: "dpm_2",
      scheduler: "sgm_uniform",
    });
    expect(g[7].inputs.vae).toEqual(["8", 2]);
    expect(g[14].inputs.quality).toBe("320k");
  }
});
test("ACE mode stays independent of YuE2 and stages match graph IDs", () => {
  const g = musicGraph("unit", { prompt: "soft jazz" });
  expect(g[9]).toBeUndefined();
  expect(g[6].inputs.positive).toEqual(["3", 0]);
  expect(g[7].inputs.vae).toEqual(["1", 2]);
  expect(["3", "9", "6", "7", "14"].map(musicStage)).toEqual([
    "codes",
    "conditioning",
    "sampling",
    "encoding",
    "encoding",
  ]);
});
