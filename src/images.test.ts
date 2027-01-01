import { test, expect } from "bun:test";
import { mkdirSync, unlinkSync } from "node:fs";
import { prepare, file } from "./images";
import sharp from "sharp";
test("inpainting preserves unmasked pixels and outpainting centers the original", async () => {
  mkdirSync("data", { recursive: true });
  const imageId = crypto.randomUUID(),
    maskId = crypto.randomUUID();
  try {
    await sharp({
      create: { width: 2, height: 1, channels: 4, background: "red" },
    })
      .png()
      .toFile(file(imageId));
    await sharp(Buffer.from([255, 0, 0, 191, 0, 0, 0, 0]), {
      raw: { width: 2, height: 1, channels: 4 },
    })
      .png()
      .toFile(file(maskId));
    const result = await prepare({
      op: "inpaint_image",
      imageId,
      maskId,
      prompt: "",
    });
    expect([...(await sharp(result.image!).raw().toBuffer())]).toEqual([
      255, 0, 0, 0, 255, 0, 0, 255,
    ]);
    const vertical = await prepare({
      op: "outpaint_image",
      imageId,
      aspectRatio: "9:16",
      prompt: "",
    });
    const alpha = await sharp(vertical.image!)
      .extractChannel("alpha")
      .raw()
      .toBuffer();
    expect(alpha[0]).toBe(0);
    expect(alpha[alpha.length / 2]).toBe(255);
  } finally {
    for (const id of [imageId, maskId])
      if (await Bun.file(file(id)).exists()) unlinkSync(file(id));
  }
});

import { workflow } from "./images";
test("image edits use Qwen Image 2.1 with the reference latent and optional mask", async () => {
  for (const op of ["edit_image", "inpaint_image", "outpaint_image"] as const) {
    const graph = await workflow(
      { op, prompt: "Change the lighting" },
      { width: 1024, height: 1024, name: "input.png", checkpoint: "" },
    );
    expect(graph["1"].inputs.unet_name).toContain("qwen_image_2.1");
    expect(graph["2"].class_type).toBe("TextEncodeQwenImage21");
    expect(graph["2"].inputs["images.image_1"]).toEqual([
      op === "edit_image" ? "8" : "11",
      0,
    ]);
    expect(graph["5"].inputs.negative).toEqual(["2", 1]);
    expect(graph["9"].inputs.clip_name).toBe("qwen3vl_8b_nvfp4_heretic.safetensors");
    expect(graph["10"].inputs.vae_name).toContain("2.1_vae");
    if (op === "edit_image")
      expect(graph["5"].inputs.latent_image).toEqual(["2", 2]);
    else {
      expect(graph["11"].inputs).toMatchObject({
        image: ["8", 0],
        resolution_steps: 32,
      });
      expect(graph["2"].inputs.resolution).toBe(0);
      expect(graph["12"].class_type).toBe("VAEEncode");
      expect(graph["12"].inputs).toEqual({ pixels: ["11", 0], vae: ["10", 0] });
      expect(graph["4"].inputs).toMatchObject({
        samples: ["12", 0],
        mask: ["8", 1],
      });
      expect(graph["5"].inputs.latent_image).toEqual(["4", 0]);
    }
  }
});

import { chooseProfile, routingSchema, validateRouting } from "./image-routing";
test("offline routing matches model and adapters by context and keeps editing independent", async () => {
  const rules = [
    { model: "photo", context: "retratos fotográficos", loras: [] },
    {
      model: "paint",
      context: "ilustração",
      loras: [
        { name: "ink", strength: 0.55, context: "tinta" },
        { name: "soft", strength: 0.9, context: "pastel" },
        { name: "oil", strength: 1, context: "óleo" },
      ],
    },
  ];
  expect(
    await chooseProfile(rules, false, {
      instruction: "ilustracao com tinta pastel",
    }),
  ).toEqual({
    model: "paint",
    loras: [
      { name: "ink", strength: 0.55 },
      { name: "soft", strength: 0.9 },
    ],
  });
  expect(
    await chooseProfile(rules, false, { instruction: "paisagem" }),
  ).toBeUndefined();
  expect(
    await chooseProfile([rules[1]], true, { instruction: "retratos" }),
  ).toEqual({
    model: "paint",
    loras: [],
  });
  const catalog = {
    models: [
      {
        id: "paint",
        label: "Paint",
        family: "krea2" as const,
        loras: ["ink", "soft", "oil"],
      },
    ],
    upscalers: [],
  };
  expect(() =>
    validateRouting({ generation: [], editing: rules[1] }, catalog),
  ).toThrow();
  expect(() =>
    validateRouting(
      { generation: [rules[1], rules[1]], editing: null },
      catalog,
    ),
  ).toThrow();
  expect(
    routingSchema.safeParse({
      editing: null,
      generation: [{ model: "paint", context: " ", loras: [] }],
    }).success,
  ).toBe(false);
});

import { imagePrompt } from "./image-direction";
test("family-specific image descriptions preserve lettering, framing and reference scope", () => {
  const scene = {
    op: "generate_image" as const,
    prompt: 'Shop sign "Café São João"',
    direction: { composition: "Low angle", lighting: "Soft window light" },
  };
  for (const family of ["sdxl", "qwen", "krea2"] as const) {
    const prompt = imagePrompt(scene, family, 768, 1344);
    expect(prompt).toContain('"Café São João"');
    expect(prompt).toContain("vertical");
    expect(prompt).toContain("Soft window light");
  }
  const edit = {
    op: "inpaint_image" as const,
    prompt: "Remove the chair",
    direction: { result: "Continuous oak floor", preserve: "Window frame" },
  };
  expect(imagePrompt(edit, "sdxl", 900, 900)).toStartWith(
    "Continuous oak floor",
  );
  expect(imagePrompt(edit, "qwen", 900, 900)).toContain("only the masked area");
  expect(imagePrompt(edit, "qwen", 900, 900)).toContain("Window frame");
  expect(imagePrompt({ ...edit, op: "upscale_image" }, "qwen", 900, 900)).toBe(
    edit.prompt,
  );
});

import { upscaleSize } from "./image-options";
test("4K and 8K presets keep the aspect ratio and reject oversized pictures", () => {
  expect(upscaleSize(1280, 720, 7680)).toEqual({
    width: 7680,
    height: 4320,
    valid: true,
  });
  expect(upscaleSize(600, 1200, 3840)).toEqual({
    width: 1920,
    height: 3840,
    valid: true,
  });
  expect(upscaleSize(2048, 2048, 8).valid).toBe(false);
});
test("reference ordering and seed are stable across edits and original generations", async () => {
  for (const op of ["edit_image", "generate_image"] as const) {
    const prompt = await workflow(
      {
        op,
        seed: 0,
        prompt: "Two references",
        bindings:[
          {id:"one",role:"Character",influence:"Strong"},
          {id:"two",role:"Scene",influence:"Subtle"},
        ],
        imageId: op === "edit_image" ? "original" : undefined,
      },
      { name: "original.png", width: 1024, height: 1024, checkpoint: "" },
      undefined,
      ["one.png", "two.png"],
    );
    expect(prompt["5"].inputs.seed).toEqual(0);
    expect(prompt["2"].inputs.prompt).toContain("Reference image "+(op==="edit_image"?3:2)+": subtle influence for environment");
    expect(prompt["2"].inputs.prompt).toContain("Reference image "+(op==="edit_image"?2:1)+": strong influence for character");
    expect(prompt["2"].inputs["images.image_1"]).toEqual([
      op === "edit_image" ? "8" : "ref0",
      0,
    ]);
    expect(
      prompt["2"].inputs["images.image_" + (op === "edit_image" ? 3 : 2)],
    ).toEqual(["ref1", 0]);
  }
});
test("SDXL guides attach to the sampler and carry the chosen strength", async () => {
  for (const guide of ["structure", "style"] as const) {
    const prompt = await workflow(
      { op: "generate_image", prompt: "Design", guide, strength: 0.45 },
      { name: "", width: 1024, height: 1024, checkpoint: "xl" },
      {
        upscalers: [],
        models: [],
        studio: { control: "canny-xl", adapter: "STANDARD" },
      },
      ["source.png"],
    );
    expect(
      prompt["5"].inputs[guide === "structure" ? "positive" : "model"],
    ).toEqual(["apply", 0]);
    expect(
      prompt.apply.inputs[guide === "structure" ? "strength" : "weight"],
    ).toBe(0.45);
  }
});
test("asymmetric expansion preserves the source at the exact offset", async () => {
  const imageId = crypto.randomUUID();
  try {
    await sharp({
      create: { width: 32, height: 16, channels: 3, background: "red" },
    })
      .png()
      .toFile(file(imageId));
    const result = await prepare({
      op: "outpaint_image",
      imageId,
      prompt: "",
      margins: { left: 12, right: 9, top: 2, bottom: 10 },
    });
    expect([result.width, result.height]).toEqual([53, 28]);
    const alpha = await sharp(result.image!)
      .extractChannel("alpha")
      .raw()
      .toBuffer();
    expect([...alpha.slice(2 * 53 + 11, 2 * 53 + 14)]).toEqual([0, 255, 255]);
  } finally {
    unlinkSync(file(imageId));
  }
});

test("activity identifies the loader in the submitted graph, excluding text encoders", async () => {
  const { workflowModel } = await import("./images");
  for (const [name, expected] of [
    ["generate_krea2", "krea2_turbo_fp8_scaled.safetensors"],
    ["edit_image", "qwen_image_2.1_int8_convrot.safetensors"],
    ["sdxl/generate_image", "$checkpoint"],
    ["upscale_model", "$upscaler"],
  ]) {
    expect(
      workflowModel(await Bun.file("workflows/" + name + ".json").json()),
    ).toBe(expected);
  }
  expect(workflowModel({})).toBeUndefined();
});

test("masked edits feather inside the selection and preserve original transparency", async () => {
  const { blendInpaint } = await import("./images");
  const source = file(crypto.randomUUID()),
    mask = file(crypto.randomUUID());
  try {
    await sharp({
      create: {
        width: 240,
        height: 160,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0.5 },
      },
    })
      .png()
      .toFile(source);
    await sharp(
      Buffer.from(
        '<svg width="240" height="160" xmlns="http://www.w3.org/2000/svg"><rect x="60" y="40" width="120" height="80" fill="white"/></svg>',
      ),
    )
      .png()
      .toFile(mask);
    const fill = await sharp({
      create: { width: 120, height: 80, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const output = await sharp(await blendInpaint(source, mask, fill))
      .raw()
      .toBuffer();
    const at = (x: number) => output[(80 * 240 + x) * 4];
    expect(at(59)).toBe(0);
    expect(at(60)).toBeGreaterThan(0);
    expect(at(60)).toBeLessThan(at(63));
    expect(at(120)).toBe(255);
    expect(output[(80 * 240 + 120) * 4 + 3]).toBe(128);
  } finally {
    for (const path of [source, mask])
      if (await Bun.file(path).exists()) unlinkSync(path);
  }
});

import { studioGraph } from "./studio-graphs";
test("SAM combines text matches at adjustable confidence and preserves point sensitivity", () => {
  const graph = (input: {label?: string; threshold?: number; x?: number; y?: number}) =>
    studioGraph(
      { op: "edit_image", prompt: "", selection: {mode:"object", ...input} },
      "sample.png", 800, 500, {models:[],upscalers:[],studio:{sam:"sam3"}}
    );
  const detect=(input:Parameters<typeof graph>[0])=>graph(input)["2"].inputs;
  expect(graph({label:"hand"})["3"].inputs.text).toBe("hand:32");
  expect(graph({label:"hand, shoe"})["3"].inputs.text).toBe("hand:32, shoe:32");
  expect(graph({x:0.3,y:0.4})["3"]).toBeUndefined();
  expect(detect({label:"hand"})).toMatchObject({individual_masks:false, threshold:0.35,conditioning:["3",0]});
  expect(detect({label:"hand",threshold:0.12}).threshold).toBe(0.12);
  expect(detect({x:0.75,y:0.2,threshold:0.12})).toMatchObject({threshold:0.35,positive_coords:'[{"x":600,"y":100}]'});
});
