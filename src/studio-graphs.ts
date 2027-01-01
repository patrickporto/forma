import type { Task } from "./images";
import type { ImageCatalog } from "./image-options";
import { tr } from "./i18n";
type Graph = Record<
  string,
  { class_type: string; inputs: Record<string, unknown> }
>;
function node(class_type: string, inputs: Record<string, unknown>) {
  return { class_type, inputs };
}
export function studioGraph(
  task: Task,
  name: string,
  width: number,
  height: number,
  list?: ImageCatalog,
): Graph {
  const caps = list?.studio;
  const graph: Graph = {
    "8": node("LoadImage", { image: name }),
    "7": node("SaveImage", { images: ["6", 0], filename_prefix: "Forma" }),
  };
  if (task.selection) {
    if (task.selection.mode === "foreground" && caps?.background) {
      graph["1"] = node("LoadBackgroundRemovalModel", {
        bg_removal_name: caps.background,
      });
      graph["2"] = node("RemoveBackground", {
        image: ["8", 0],
        bg_removal_model: ["1", 0],
      });
    } else if (task.selection.mode === "object" && caps?.sam) {
      const { x, y } = task.selection;
      // SAM3 defaults to one detection per category, even in union mode.
      const label = task.selection.label?.replace(/[()]/g, "").split(",")
        .map(part => part.replace(/:\s*[\d.]+\s*$/, "").trim())
        .filter(Boolean).map(category => category + ":32").join(", ");
      if (task.selection.label && !label) throw Error(tr("No object found"));
      graph["1"] = node("CheckpointLoaderSimple", { ckpt_name: caps.sam });
      if (label)
        graph["3"] = node("CLIPTextEncode", { clip: ["1", 1], text: label });
      graph["2"] = node("SAM3_Detect", {
        model: ["1", 0],
        image: ["8", 0],
        threshold: label ? (task.selection.threshold ?? 0.35) : 0.35,
        individual_masks: false,
        refine_iterations: 2,
        ...(label
          ? { conditioning: ["3", 0] }
          : {
              positive_coords: JSON.stringify([
                {
                  x: Math.floor((x ?? 0.5) * width),
                  y: Math.floor((y ?? 0.5) * height),
                },
              ]),
            }),
      });
    } else throw Error(tr("Image tool unavailable"));
    graph["6"] = node("MaskToImage", { mask: ["2", 0] });
    return graph;
  }
  if (!caps?.ideogram) throw Error(tr("Image tool unavailable"));
  const caption = JSON.stringify({
    instruction_caption: {
      high_level_instruction: task.prompt,
      content_change_instructions: [{ type: "removal", desc: task.prompt }],
      content_that_stay_the_same: [
        {
          type: "background",
          desc: "Keep the original environment, perspective and lighting.",
        },
      ],
      style_change_instructions: [],
      style_that_stay_the_same: [],
    },
  });
  return {
    ...graph,
    "1": node("UNETLoader", {
      unet_name: caps.ideogram,
      weight_dtype: "default",
    }),
    "9": node("CLIPLoader", {
      clip_name: "qwen3vl_8b_nvfp4_heretic.safetensors",
      type: "ideogram4",
    }),
    "10": node("VAELoader", { vae_name: "flux2-vae.safetensors" }),
    "11": node("ImageScale", {
      image: ["8", 0],
      width,
      height,
      upscale_method: "lanczos",
      crop: "disabled",
    }),
    "12": node("VAEEncode", { pixels: ["11", 0], vae: ["10", 0] }),
    "2": node("CLIPTextEncode", { clip: ["9", 0], text: caption }),
    "3": node("ReferenceLatent", { conditioning: ["2", 0], latent: ["12", 0] }),
    "4": node("EmptyFlux2LatentImage", { width, height, batch_size: 1 }),
    "13": node("KSamplerSelect", { sampler_name: "euler" }),
    "14": node("Ideogram4Scheduler", {
      width,
      height,
      steps: 12,
      mu: 1.25,
      std: 2.25,
      alpha: 0.25,
    }),
    "5": node("SamplerCustom", {
      model: ["1", 0],
      add_noise: true,
      noise_seed: task.seed ?? 0,
      cfg: 1,
      positive: ["3", 0],
      negative: ["2", 0],
      sampler: ["13", 0],
      sigmas: ["14", 0],
      latent_image: ["4", 0],
    }),
    "6": node("VAEDecode", { samples: ["5", 0], vae: ["10", 0] }),
  };
}
export function guideGraph(
  graph: Graph,
  task: Task,
  names: string[],
  list?: ImageCatalog,
) {
  if (!names.length) return;
  const sampler = graph["5"].inputs;
  const caps = list?.studio;
  for (const [i, name] of names.entries()) {
    const id = "ref" + i;
    graph[id] = node("LoadImage", { image: name });
    if (!task.guide) {
      if (graph["2"].class_type !== "TextEncodeQwenImage21")
        throw Error(tr("References require Qwen Image 2.1"));
      graph["2"].inputs["images.image_" + (i + (task.imageId ? 2 : 1))] = [
        id,
        0,
      ];
      continue;
    }
    if (graph["1"].class_type !== "CheckpointLoaderSimple")
      throw Error(tr("Image tool unavailable"));
    const strength = task.strength ?? 0.7;
    if (task.guide === "structure" && caps?.control) {
      graph["edges"] = node("Canny", {
        image: [id, 0],
        low_threshold: 0.3,
        high_threshold: 0.7,
      });
      graph["control"] = node("ControlNetLoader", {
        control_net_name: caps.control,
      });
      graph["apply"] = node("ControlNetApplyAdvanced", {
        positive: sampler.positive,
        negative: sampler.negative,
        control_net: ["control", 0],
        image: ["edges", 0],
        strength,
        start_percent: 0,
        end_percent: 1,
      });
      sampler.positive = ["apply", 0];
      sampler.negative = ["apply", 1];
    } else if (task.guide === "style" && caps?.adapter) {
      graph["adapter"] = node("IPAdapterUnifiedLoader", {
        model: sampler.model,
        preset: caps.adapter,
      });
      graph["apply"] = node("IPAdapter", {
        model: ["adapter", 0],
        ipadapter: ["adapter", 1],
        image: [id, 0],
        weight: strength,
        start_at: 0,
        end_at: 1,
        weight_type: "standard",
      });
      sampler.model = ["apply", 0];
    } else throw Error(tr("Image tool unavailable"));
  }
}
