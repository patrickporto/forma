import { z } from "zod";
import type { Block } from "@blocknote/core";
import { v7 } from "uuid";
export const maxRows = 1000,
  maxCols = 52;
export const sheetRows = z
  .array(
    z
      .array(z.union([z.string().max(8000), z.number(), z.boolean(), z.null()]))
      .max(maxCols),
  )
  .min(1)
  .max(maxRows);
export const sheetInput = z.object({
  title: z.string().trim().min(1).max(180),
  action: z.enum(["create", "update"]),
  rows: sheetRows,
});
export type Rows = z.infer<typeof sheetRows>;
export function sheetBlock(rows: Rows = [[""]], id: string = v7()): Block {
  return {
    id,
    type: "codeBlock",
    props: { language: "forma-sheet" },
    content: [
      { type: "text", text: JSON.stringify(sheetRows.parse(rows)), styles: {} },
    ],
    children: [],
  };
}
export function readSheet(blocks?: Block[]) {
  const b = blocks?.[0];
  if (b?.type !== "codeBlock" || b.props.language !== "forma-sheet") return;
  if (blocks?.length !== 1) throw Error("Invalid spreadsheet");
  return sheetRows.parse(
    JSON.parse(
      b.content.map((c) => (c.type === "text" ? c.text : "")).join(""),
    ),
  );
}
export function columnLabel(i: number): string {
  return (
    (i >= 26 ? columnLabel(Math.floor(i / 26) - 1) : "") +
    String.fromCharCode(65 + (i % 26))
  );
}
export function requestsSheet(text: string) {
  const s = text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  return (
    /^(?:(?:please|por favor|voce pode|pode|can you|could you)[, ]+)*(?:crie|cria|criar|faca|faz|monte|monta|gere|gera|quero|preciso de|atualize|edite|create|build|make|generate|update|edit|i need)\b[^.!?\n]{0,80}\b(?:planilhas?|spreadsheet|excel sheet|workbook)\b/.test(
      s,
    ) &&
    !/\b(?:site|website|documento|document|tutorial|video|imagem|image|script)\b.*\b(?:planilhas?|spreadsheets?|excel)\b/.test(
      s,
    )
  );
}
