import { test, expect } from "bun:test";
import { connections, rankFacts, writingCorrection } from "./personalization";

test("memories link a person to a shared project without grouping generic preferences", async () => {
  const rows = [
    "Trabalho com Lívia no Atlas",
    "Lívia coordena a equipe",
    "Atlas usa SQLite",
    "Prefiro respostas curtas",
  ].map((body, i) => ({ id: String(i), body, slot: "topic:" + i, updated: 1 }));
  expect(connections(rows)[0].map((r) => r.id)).toEqual(["1", "2"]);
  expect((await rankFacts(rows, "Quem coordena a equipe?"))[0].id).toBe("1");
});
test("writing corrections are limited to direct requests", () => {
  expect(writingCorrection("Seja mais breve!")).toEqual([
    "length",
    "Prefer concise answers",
  ]);
  expect(writingCorrection("Resuma só este documento")).toBeUndefined();
  expect(writingCorrection("He said: shorter")).toBeUndefined();
});
