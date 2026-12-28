import { test, expect } from "bun:test";
import { wantsMusic } from "./music-intent";
test("direct music prompts select audio", () => {
  for (const prompt of [
    "Crie uma música instrumental",
    "Criar música: piano leve",
    "Faça uma trilha sonora",
    "Gere um beat",
    "Compose a song",
    "Create music: jazz",
    "/music solo piano",
    "Quero uma canção original",
  ])
    expect(wantsMusic(prompt)).toBe(true);
});
test("discussion, artwork, lyrics and video stay separate", () => {
  for (const prompt of [
    "Como criar uma música?",
    "Crie uma capa para a música",
    "Faça um vídeo com música",
    "Crie uma letra de música",
    "Generate a music video",
    "Create a music player",
    "Write song lyrics",
  ])
    expect(wantsMusic(prompt)).toBe(false);
});

import { vocalMode, hasLyrics } from "./music-intent";
import { musicGraph } from "./ace-music";
test("a rap with rhymes requires real lyrics, unlike an instrumental beat", () => {
  expect(vocalMode("Crie um rap com uma letra engraçada e rimada")).toBe(
    "vocal",
  );
  expect(vocalMode("Rap instrumental sem letra", "male vocals")).toBe(
    "instrumental",
  );
  expect(vocalMode("Crie uma música", "upbeat, male vocals")).toBe("vocal");
  for (const empty of ["", "[Instrumental]", "none", "[Verse]"])
    expect(hasLyrics(empty)).toBe(false);
  const lyrics = "[Verse]\nA janela se abriu\nE o gato fugiu";
  const encoder = musicGraph("test", { prompt: "funny rap", lyrics })[3].inputs;
  expect(encoder.lyrics).toBe(lyrics);
  expect(encoder.caption).not.toContain("no vocals");
});
