import { test, expect } from "bun:test";
import { palette } from "./palette";
import { videoGraph } from "./h3";
test("extract dominant colors without transparent pixels", () => {
  const result = palette(
    new Uint8ClampedArray([
      255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 255, 0, 0,
    ]),
  );
  expect(result?.hex).toEqual(["#FF0000", "#0000FF"]);
  expect(result?.tags).toContain("Warm");
});
test("H3 supports text, image and video references and silent MP4", () => {
  for (const source of [undefined, "photo.png", "clip.mp4"]) {
    const g = videoGraph("job", "Water", true, 124, 2, source);
    expect(g["6"].inputs.width).toBe(480);
    expect(g["13"].inputs.audio).toBeUndefined();
    expect(g["14"].inputs.format).toBe("mp4");
    if (source)
      expect(
        g["6"].inputs[
          source === "photo.png"
            ? "ref_images.ref_image_0"
            : "ref_videos.ref_video_0"
        ],
      ).toBeDefined();
    else expect(g["4"]).toBeUndefined();
  }
});
import { videoOptions } from "./video-options";
test("H3 keyframes, sound and camera are applied to the intended nodes", () => {
  const g = videoGraph(
    "test",
    "Wind",
    false,
    124,
    17,
    "start.png",
    videoOptions.parse({
      mode: "frames",
      camera: "Tracking",
      audio: true,
      loras: [
        { name: "a", strength: 0.5 },
        { name: "b", strength: 0.4 },
      ],
    }),
    ["end.png"],
  );
  expect(g["6"].inputs.last_frame).toEqual(["pic1", 0]);
  expect(g["6"].inputs.prompt).toContain("Tracking");
  expect(g["13"].inputs.audio).toEqual(["16", 0]);
  expect(g.l1.inputs.model).toEqual(["l0", 0]);
});
test("H3 temporal continuation and selective compositing", () => {
  const g = videoGraph(
    "test",
    "Wind",
    true,
    243,
    17,
    "source.mp4",
    videoOptions.parse({ mode: "extend", latent: true, windows: true }),
    [],
    "parent",
  );
  expect(g.motion.inputs.context_latent).toEqual(["prior", 0]);
  expect(g["13"].inputs.images).toEqual(["trim", 0]);
  expect(g.cache.inputs.latent).toEqual(["7", 0]);
  const edit = videoGraph(
    "test",
    "blue",
    false,
    124,
    4,
    "source.mp4",
    videoOptions.parse({ object: "jacket" }),
  );
  expect(edit.composite.inputs.mask).toEqual(["mask", 0]);
  expect(edit.track.class_type).toBe("SAM3_VideoTrack");
});
