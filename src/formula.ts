import { HyperFormula } from "hyperformula";
import { aliases, calculate } from "./sheet-calc";
import { type Rows } from "./sheet";

const names = new Set(HyperFormula.getRegisteredFunctionNames("enGB"));
const catalog = [
  ...new Set([
    ...names,
    ...Array.from(aliases.keys()).filter((k) => names.has(aliases.get(k)!)),
  ]),
].sort((a, b) => a.length - b.length || a.localeCompare(b));
export function tokens(value: string) {
  if (!value.startsWith("=")) return [{ text: value, kind: "plain", index: 0 }];
  return Array.from(
    value.matchAll(
      /"(?:[^"]|"")*"?|\$?[A-Za-z]{1,2}\$?\d+\b(?!\()|[\p{L}_][\p{L}_.\d]*|(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?|./gsu,
    ),
    (m) => {
      const text = m[0],
        index = m.index!;
      const kind = text.startsWith('"')
        ? "string"
        : /^\$?[a-z]{1,2}\$?\d+$/i.test(text)
          ? "ref"
          : /^[\p{L}_]/u.test(text)
            ? "fn"
            : /^[\d.]/.test(text)
              ? "num"
              : "op";
      return { text, kind, index };
    },
  );
}
export function context(value: string, pos: number) {
  const stack: { name: string; arg: number }[] = [];
  let previous = "",
    prefix = "",
    start = pos,
    end = pos;
  for (const { text, index, kind } of tokens(value)) {
    if (index >= pos) break;
    if (kind === "fn" && index + text.length >= pos) {
      prefix = value.slice(index, pos).toUpperCase();
      start = index;
      end = index + text.length;
    }
    if (text === "(") stack.push({ name: previous, arg: 0 });
    if (text === ")") stack.pop();
    if ((text === ";" || text === ",") && stack.length) stack.at(-1)!.arg++;
    if (text.trim()) previous = kind === "fn" ? text.toUpperCase() : "";
  }
  const matches = prefix
    ? catalog.filter((k) => k.startsWith(prefix)).slice(0, 8)
    : [];
  return {
    matches,
    active: stack.reverse().find((s) => s.name),
    insert(name: string) {
      const right = value.slice(end),
        open = right.match(/^\s*\(/)?.[0];
      const left = value.slice(0, start) + name;
      return {
        value: left + (open ? "" : "()") + right,
        pos: left.length + (open?.length ?? 1),
      };
    },
  };
}
const examples: Record<string, string> = {
  SUM: "A2:A10",
  AVERAGE: "B2:B20",
  MAX: "A1:A5",
  MIN: "A1:A5",
  IF: 'B2>0, "Yes", "No"',
  SUMIF: 'A2:A9, "Food", B2:B9',
  COUNTIF: 'A2:A10, ">0"',
  ROUND: "A2, 2",
  VLOOKUP: "A2, B2:D20, 3, FALSE",
  IFERROR: "A2/B2, 0",
  COUNT: "A2:A10",
  CONCATENATE: 'A2, " ", B2',
};
const labels: Record<string, [string, string]> = {
  SUM: ["numbers or range", "números ou intervalo"],
  AVERAGE: ["numbers or range", "números ou intervalo"],
  IF: ["condition,if true,[if false]", "condição,se verdadeiro,[se falso]"],
  SUMIF: [
    "range,criterion,[sum range]",
    "intervalo,critério,[intervalo da soma]",
  ],
  COUNTIF: ["range,criterion", "intervalo,critério"],
  VLOOKUP: ["key,table,column,[sorted]", "chave,tabela,coluna,[ordenada]"],
  ROUND: ["number,[digits]", "número,[casas]"],
  IFERROR: ["value,fallback", "valor,se erro"],
};
export function signature(name: string, portuguese = false) {
  const key = aliases.get(name) ?? name;
  const meta = names.has(key)
    ? HyperFormula.getFunctionPlugin(key)?.implementedFunctions[key]
    : undefined;
  const args =
    meta?.parameters?.map((p) => {
      const label = p.argumentType.toLowerCase();
      return p.optionalArg || "defaultValue" in p ? "[" + label + "]" : label;
    }) ?? [];
  return {
    args: labels[key]?.[portuguese ? 1 : 0].split(",") ?? args,
    repeat: meta?.repeatLastArgs,
    example: examples[key] ? name + "(" + examples[key] + ")" : undefined,
  };
}
export function withValue(
  rows: Rows,
  cell: { row: number; col: number },
  value: string,
) {
  const next = Array.from(
    { length: Math.max(rows.length, cell.row + 1) },
    (_, i) => rows[i] ?? [],
  );
  const row = [...next[cell.row]];
  while (row.length <= cell.col) row.push(null);
  row[cell.col] = value;
  next[cell.row] = row;
  return next;
}
export function preview(
  rows: Rows,
  cell: { row: number; col: number },
  value: string,
) {
  if (!value.startsWith("=") || value.length > 8000 || /[\r\n]/.test(value))
    throw Error();
  const result =
    calculate(withValue(rows, cell, value))[cell.row]?.[cell.col] ?? "";
  return {
    value,
    result,
    invalid:
      /^#(DIV\/0!|ERROR!|NAME\?|VALUE!|REF!|NUM!|N\/A|CYCLE!|LIC!|SPILL!)$/.test(
        result,
      ),
  };
}
