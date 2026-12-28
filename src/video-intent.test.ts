import { test, expect } from "bun:test";
import { wantsVideo } from "./video-intent";
test("explicit video requests override image creation and image mentions", () => {
  for (const prompt of [
    "Crie um vídeo de @Jardim",
    "Faça um vídeo usando essa imagem",
    "Gere um video de 5 segundos",
    "Transforme a foto em um vídeo",
    "Anime esta imagem",
    "Quero criar uma animação",
    "Make a short video of a train",
    "Animate @Forest",
    "Turn this into a video",
  ])
    expect(wantsVideo(prompt)).toBe(true);
});
test("discussion and related assets are not video renders", () => {
  for (const prompt of [
    "Crie uma capa para o vídeo",
    "Explique como gerar um vídeo",
    "Crie um storyboard de vídeo",
    "Faça uma imagem de um filme",
    "Não gere um vídeo",
    "Como criar vídeos?",
    "Create a video game",
    "Write a video script",
    "Generate a still from this video",
    "Anime style portrait",
  ])
    expect(wantsVideo(prompt)).toBe(false);
});
