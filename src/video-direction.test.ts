import { expect, test } from "bun:test";
import { videoDirection } from "./video-direction";

test("shorts pace the reveal across the storyboard", () => {
  const d = videoDirection("Reel com revelação e contagem regressiva");
  for (const cue of [
    "1.5s",
    "final 15%",
    "at zero",
    "semitone",
    "across clips",
  ])
    expect(d).toContain(cue);
});

test("silent continuous reference animation preserves camera and loop", () => {
  const d = videoDirection(
    "Anime esta imagem em loop sem áudio, câmera fixa, sem cortes",
  );
  expect(d).toContain("reference identity");
  expect(d).toContain("uninterrupted");
  expect(d).toContain("match final position");
  expect(d).not.toMatch(/crossfade|thud|shake|slow push|cut before/);
});

test("calm shots permit gradual movement", () => {
  const d = videoDirection("Plano contemplativo de uma floresta");
  expect(d).toContain("slow push");
  expect(d).not.toContain("cut before");
});

test("speech, captions and effects follow the brief without copying its contents", () => {
  const d = videoDirection("Podcast com legendas karaoke e títulos XYZ123");
  expect(d).toContain("130%");
  expect(d).toContain("62%");
  expect(d).toContain("1/5/10/14");
  expect(d).not.toContain("XYZ123");
  expect(videoDirection("Podcast sem legendas")).not.toContain("karaoke");
});

test("action timing distinguishes high frame rate sources from generated footage", () => {
  const d = videoDirection("Action montage with whip pan");
  expect(d).toContain("verified 60+ fps");
  expect(d).toContain("24 fps footage at native speed");
  expect(d).toContain("directional blur");
  expect(d).toContain("20px");
});
