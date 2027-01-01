import {
  dimensions,
  directVideo,
  videoOptions,
  type VideoOptions,
} from "./video-options";
export function videoGraph(
  id: string,
  prompt: string,
  portrait: boolean,
  length: number,
  seed: number,
  source?: string,
  o: VideoOptions = videoOptions.parse({}),
  extra: string[] = [],
  latentId?: string,
) {
  const graph: Record<
    string,
    { class_type: string; inputs: Record<string, unknown> }
  > = {};
  function node(
    key: string,
    class_type: string,
    inputs: Record<string, unknown>,
  ): [string, number] {
    graph[key] = { class_type, inputs };
    return [key, 0];
  }
  const { width, height } = dimensions(portrait, o);
  const modelName =
    o.mode === "frames"
      ? process.env.H3_FRAMES_MODEL ||
        "minimax_h3_fl2va_pruned_int8_convrot.safetensors"
      : o.model ||
        process.env.H3_MODEL ||
        "minimax_h3_ref2va_int8_convrot.safetensors";
  let model = node("1", "UNETLoader", {
    unet_name: modelName,
    weight_dtype: "default",
  });
  const clip = node("2", "CLIPLoader", {
    clip_name:
      process.env.H3_CLIP || "qwen3vl_32b_heretic_minimax_h3_nvfp4.safetensors",
    type: "minimax",
    device: "default",
  });
  const vae = node("3", "VAELoader", {
    vae_name: process.env.H3_VAE || "minimax_h3_video_vae_fp16.safetensors",
  });
  const audioVae = o.audio
    ? node("15", "VAELoader", {
        vae_name:
          process.env.H3_AUDIO_VAE || "minimax_h3_audio_vae_fp32.safetensors",
      })
    : undefined;
  const refs: Record<string, unknown> = {};
  const pictures = [source, ...extra].filter(
    (s): s is string => !!s && !s.endsWith(".mp4"),
  );
  const videos = [source, ...extra].filter(
    (s): s is string => !!s && s.endsWith(".mp4"),
  );
  let frames: [string, number] | undefined;
  videos.forEach((file, i) => {
    const link = node(i ? "v" + i : "5", "GetVideoComponents", {
      video: node(i ? "file" + i : "4", "LoadVideo", { file }),
    });
    if (!i) frames = link;
    if (o.mode !== "extend") refs["ref_videos.ref_video_" + i] = link;
  });
  pictures.forEach((image, i) => {
    refs[
      o.mode === "frames"
        ? i
          ? "last_frame"
          : "first_frame"
        : "ref_images.ref_image_" + i
    ] = node("pic" + i, "LoadImage", { image });
  });
  prompt = directVideo(prompt, o);
  if (o.mode === "frames" && pictures.length > 2)
    throw Error("Choose one or two keyframes");
  if (o.mode !== "frames") {
    if (videos.length && o.mode !== "extend")
      prompt =
        "Edit <Video 1>. Preserve motion and composition except for requested changes. " +
        prompt;
    if (pictures.length)
      prompt =
        "Keep the appearance of " +
        pictures.map((_, i) => "<Picture " + (i + 1) + ">").join(", ") +
        ". " +
        prompt;
  }
  for (const [i, l] of o.loras.entries())
    model = node("l" + i, "LoraLoaderModelOnly", {
      model,
      lora_name: l.name,
      strength_model: l.strength,
    });
  if (o.fast)
    model = node("fast", "MiniMaxH3FastPatch", {
      model,
      attention_mode: "auto_spark",
      spark_keep_percent: 20,
      spark_min_tokens: 16384,
      ref_sparsity: "exact_kv_and_rows",
      bypass_lora: "none",
      bypass_lora_strength: 1,
      pass2_refiner_lora: "none",
      pass2_refiner_strength: 0.7,
      pass2_max_sigma: 0.9,
      block_cache: "off",
      fp16_accumulation: true,
    });
  if (o.windows && length > 124)
    model = node("window", "MiniMaxH3ContextWindows", {
      model,
      context_length: 124,
      context_overlap: 39,
      fuse_method: "pyramid",
      freenoise: true,
      split_conds_to_windows: false,
    });
  if (o.control && frames)
    model = node("control", "MiniMaxH3FunControlNetApply", {
      model,
      model_patch: node("patch", "ModelPatchLoader", { name: o.control }),
      vae,
      strength: 1,
      start_percent: 0,
      end_percent: 1,
      control_video: frames,
    });
  let conditioning = node(
    "6",
    o.mode === "frames" ? "MiniMaxH3ImageToVideo" : "MiniMaxH3ReferenceToVideo",
    {
      clip,
      vae,
      prompt,
      width,
      height,
      length,
      ...(o.mode === "frames" ? {} : { ref_image_size: "match" }),
      ...refs,
    },
  );
  let latent: [string, number] = ["6", 1];
  if (o.mode === "extend") {
    conditioning = node("motion", "MiniMaxH3MotionContext", {
      conditioning,
      latent,
      vae,
      context_length: "22",
      audio_context_length: 18,
      hold: "masked",
      geiru_drop: false,
      sound_release: 12,
      ...(latentId
        ? {
            context_latent: node("prior", "MiniMaxH3MotionContextLoadLatent", {
              latent_path: "forma/" + latentId,
              clip_index: 1,
            }),
          }
        : { context_frames: frames }),
    });
    latent = ["motion", 2];
  }
  const steps = o.quality === "Draft" ? 8 : o.quality === "Final" ? 30 : 20;
  let samples = node("7", "SamplerCustomAdvanced", {
    noise: node("8", "RandomNoise", { noise_seed: seed }),
    guider: node("9", "BasicGuider", { model, conditioning }),
    sampler: node("10", "KSamplerSelect", { sampler_name: "res_multistep" }),
    sigmas: node("11", "BasicScheduler", {
      model,
      scheduler: "simple",
      steps,
      denoise: 1,
    }),
    latent_image: latent,
  });
  if (o.latent)
    node("cache", "MiniMaxH3MotionContextSaveLatent", {
      latent: samples,
      filename_prefix: "forma/" + id + "/clip",
      clip_index: 1,
    });
  if (o.spatial)
    samples = node("spatial", "MiniMaxH3LatentUpscaleWithModel", {
      model: node("scaleModel", "LatentUpscaleModelLoader", {
        model_name: o.spatial,
      }),
      samples,
      width: width * 2,
      height: height * 2,
    });
  if (o.mode === "retime") {
    if (!latentId) throw Error("A saved latent is required");
    samples = node("temporal", "MiniMaxH3TemporalUpscaler", {
      samples: node("prior", "MiniMaxH3MotionContextLoadLatent", {
        latent_path: "forma/" + latentId,
        clip_index: 1,
        stock_format: true,
      }),
      conditioning,
      checkpoint: "minimax_h3_temporal_upscaler_4x_desmear_v2_bf16.safetensors",
      motion_mode: "full_2x",
      spatial_scale: 1,
    });
  }
  let images = node("12", "VAEDecode", { samples, vae });
  let audio = audioVae
    ? node("16", "VAEDecodeAudio", { samples, vae: audioVae })
    : undefined;
  if (o.mode === "extend") {
    images = node("trim", "MiniMaxH3MotionContextTrim", {
      images,
      trim_frames: ["motion", 1],
      ...(audio ? { audio } : {}),
    });
    if (audio) audio = ["trim", 1];
  }
  if (o.object && frames) {
    const sam = node("sam", "CheckpointLoaderSimple", {
      ckpt_name: process.env.H3_SAM || "sam3.1_multiplex_fp16.safetensors",
    });
    const original = node("original", "ImageScale", {
      image: frames,
      upscale_method: "lanczos",
      width,
      height,
      crop: "center",
    });
    const track = node("track", "SAM3_VideoTrack", {
      images: original,
      model: sam,
      detection_threshold: 0.4,
      max_objects: 1,
      detect_interval: 1,
      conditioning: node("label", "CLIPTextEncode", {
        clip: ["sam", 1],
        text: o.object,
      }),
    });
    images = node("composite", "ImageCompositeMasked", {
      destination: original,
      source: images,
      x: 0,
      y: 0,
      resize_source: true,
      mask: node("mask", "SAM3_TrackToMask", {
        track_data: track,
        object_indices: "",
      }),
    });
  }
  const video = node("13", "CreateVideo", {
    images,
    fps: o.mode === "retime" ? 48 : 24,
    ...(audio ? { audio } : {}),
  });
  node("14", "SaveVideo", {
    video,
    filename_prefix: "forma/" + id,
    format: "mp4",
    "format.codec": "auto",
  });
  return graph;
}
