import { expect, test } from "bun:test";
import { discover } from "./image-catalog";
import {
  chooseProfile,
  compatibleEdit,
  routingSchema,
  validateRouting,
} from "./image-routing";
import { workflow } from "./images";

const model = "krea2_turbo_fp8_scaled.safetensors";
const general = "edit/krea2_general_edit_v2.safetensors";
const identity = "krea2_identity_edit_v2_r128.safetensors";
const style = "krea2_watercolor.safetensors";
const loader = (key: string, ...values: string[]) => ({
  input: { required: { [key]: [values] } },
});
const nodes = {
  UNETLoader: loader(
    "unet_name",
    model,
    "qwen_image_2.1_int8_convrot.safetensors",
  ),
  CLIPLoader: loader(
    "clip_name",
    "qwen3-vl-4b-heretic_nvfp4.safetensors",
    "qwen3vl_8b_nvfp4_heretic.safetensors",
  ),
  VAELoader: loader(
    "vae_name",
    "qwen_image_vae.safetensors",
    "qwen_image_2.1_vae_bf16.safetensors",
  ),
  LoraLoaderModelOnly: loader("lora_name", general, identity, style),
  Krea2EditModelPatch: { input: { optional: { ref_position: [] } } },
  Krea2EditGroundedEncode: { input: { optional: { image_b: [] } } },
  ImageScaleToTotalPixels: loader("resolution_steps"),
  TextEncodeQwenImage21: {},
  GetImageSize: {},
  EmptySD3LatentImage: {},
};
const list = discover(nodes);
const profile = { model, loras: [] };
const task = {
  op: "edit_image" as const,
  imageId: "scene",
  profile,
  prompt: "Change the light",
  seed: 9,
};
const size = { width: 512, height: 512, name: "scene.png", checkpoint: "" };

test("Krea V2 needs both nodes and edit weights, separate from styles", () => {
  const krea = list.models.find((m) => m.id === model)!;
  expect(krea.kreaEdit).toEqual({ general, identity });
  expect(krea.loras).toEqual([style]);
  for (const missing of [
    "Krea2EditModelPatch",
    "Krea2EditGroundedEncode",
    "LoraLoaderModelOnly",
  ]) {
    const partial = discover({ ...nodes, [missing]: undefined });
    expect(
      partial.models.find((m) => m.id === model)?.kreaEdit,
    ).toBeUndefined();
    expect(() =>
      validateRouting(
        { generation: [], editing: { ...profile, context: "" } },
        partial,
      ),
    ).toThrow();
  }
});

test("General Edit uses one adapter after styles, preserves composition and seed", async () => {
  const graph = await workflow(
    { ...task, profile: { model, loras: [{ name: style, strength: 0.6 }] } },
    size,
    list,
  );
  expect(graph.edit.inputs).toEqual({
    model: ["20", 0],
    lora_name: general,
    strength_model: 1,
  });
  expect(graph.patch.inputs).toMatchObject({
    ref_boost: 4,
    source_image: ["scale", 0],
    vae: ["10", 0],
    target_latent: graph["5"].inputs.latent_image,
    fit_mode: "fit",
  });
  expect(graph["5"].inputs).toMatchObject({
    model: ["patch", 0],
    seed: 9,
    steps: 8,
  });
  expect(graph["2"].inputs.prompt).not.toContain("Compose for");
  expect(graph["4"].inputs.width).toEqual(["size", 0]);
  expect(graph["8"].inputs.image).toBe(size.name);
  const generated = await workflow(
    { ...task, op: "generate_image" },
    size,
    list,
  );
  expect(generated.edit).toBeUndefined();
  expect(generated["5"].inputs.model).toEqual(["1", 0]);
});

test("identity auto selection, two references and manual fidelity", async () => {
  const single = await workflow(
    { ...task, prompt: "Preserve o mesmo rosto" },
    size,
    list,
  );
  expect(single.edit.inputs.lora_name).toBe(identity);
  expect(single.patch.inputs.ref_boost).toBe(2);
  const routes = routingSchema.parse({
    generation: [],
    editing: {
      ...profile,
      context: "",
      kreaEdit: { mode: "identity", boost: 0 },
    },
  });
  validateRouting(routes, list);
  const selected = await chooseProfile([routes.editing!], true, {
    instruction: "Change light",
  });
  const graph = await workflow({ ...task, profile: selected }, size, list, [
    "person.png",
  ]);
  expect(graph.subject.inputs.image).toBe("person.png");
  expect(graph["2"].inputs.image_b).toEqual(["subject", 0]);
  expect(graph.patch.inputs).toMatchObject({
    ref_boost: 0,
    source_image_b: ["subject", 0],
    ref_boost_a: 1,
  });
  expect(graph.edit.inputs.lora_name).toBe(identity);
  expect(
    routingSchema.safeParse({
      generation: [],
      editing: { ...routes.editing, kreaEdit: { mode: "auto", boost: 99 } },
    }).success,
  ).toBe(false);
});

test("masked edits, expansion and unsupported references stay on Qwen", () => {
  expect(compatibleEdit(profile, list, "edit_image", 1)).toBe(profile);
  for (const op of ["inpaint_image", "outpaint_image"])
    expect(compatibleEdit(profile, list, op)?.model).toContain("qwen");
  expect(compatibleEdit(profile, list, "edit_image", 2)?.model).toContain(
    "qwen",
  );
  expect(
    compatibleEdit(
      { ...profile, kreaEdit: { mode: "general" } },
      list,
      "edit_image",
      1,
    )?.model,
  ).toContain("qwen");
});
