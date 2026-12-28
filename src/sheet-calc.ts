import { HyperFormula } from "hyperformula";
import { type Rows, maxRows, maxCols } from "./sheet";
import { ptPT } from "hyperformula/i18n/languages";
export const aliases = new Map(
  Object.entries(ptPT.functions).map(([key, value]) => [
    value.toUpperCase(),
    key,
  ]),
);
// Translate only function tokens and separators outside quoted text.
function normalizeValue(v: Rows[number][number]) {
  if (typeof v !== "string") return v;
  if (!v) return null;
  if (!v.startsWith("=")) return v;
  return v.replace(
    /"(?:[^"]|"")*"|[\p{L}_][\p{L}_.0-9]*(?=\s*\()|;/gu,
    (token) =>
      token === ";" ? "," : (aliases.get(token.toUpperCase()) ?? token),
  );
}
export function calculate(rows: Rows) {
  const engine = HyperFormula.buildFromArray(
    rows.map((row) => row.map(normalizeValue)),
    { licenseKey: "gpl-v3", maxRows, maxColumns: maxCols },
  );
  try {
    return engine
      .getSheetValues(0)
      .map((row) =>
        row.map((v) =>
          v === null ? "" : typeof v === "object" ? v.value : String(v),
        ),
      );
  } finally {
    engine.destroy();
  }
}
