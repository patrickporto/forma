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
