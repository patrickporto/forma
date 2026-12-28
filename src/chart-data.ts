import { language } from "./i18n";
export const kinds = [
  "table",
  "bars",
  "line",
  "area",
  "stacked",
  "donut",
  "scatter",
] as const;
export type Kind = (typeof kinds)[number];
export type Cell = number | string | null;
export type ChartData = {
  remote?: {more:boolean;total?:number;controls:Record<string,string[]>};
  fluxPath?: string;
  title: string;
  kind: Kind;
  columns: string[];
  rows: Cell[][];
  unit?: string;
  insight?: string;
  source?: string;
  illustrative?: boolean;
};
export function compatible(d: ChartData): Kind[] {
  const { columns, rows } = d;
  if (
    columns.length < 2 ||
    columns.length > 9 ||
    new Set(columns.slice(1)).size !== columns.length - 1 ||
    !rows.length ||
    rows.some(
      (r) =>
        r.length !== columns.length ||
        r[0] === null ||
        r.slice(1).some((v) => v !== null && !Number.isFinite(v)),
    )
  )
    return [];
  if (!rows.some((row) => row.slice(1).some((v) => v !== null))) return [];
  const list: Kind[] = ["bars"];
  if (rows.length > 1) list.push("line", "area");
  if (columns.length > 2 && rows.every((row) => !row.includes(null)))
    list.push("stacked");
  if (
    columns.length === 2 &&
    rows.length <= 12 &&
    new Set(rows.map((r) => String(r[0]))).size === rows.length &&
    rows.every((row) => typeof row[1] === "number" && row[1] >= 0) &&
    rows.some((row) => Number(row[1]) > 0)
  )
    list.push("donut");
  if (rows.length > 1 && rows.every((row) => typeof row[0] === "number"))
    list.push("scatter");
  return list;
}
export function csv(data: ChartData) {
  const cell = (v: Cell) => {
    if (v === null) return "";
    if (typeof v === "number") return String(v).replace(".", ",");
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(v) ? "'" + v : v;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [data.columns, ...data.rows]
      .map((row) => row.map(cell).join(";"))
      .join("\r\n")
  );
}
export const num = (n: number) =>
  n.toLocaleString(language, { maximumSignificantDigits: 15 });
export function value(n: Cell, unit?: string) {
  if (n === null) return "—";
  if (typeof n === "string") return n;
  return !unit
    ? num(n)
    : unit === "%"
      ? num(n) + "%"
      : ["R$", "US$", "€", "$"].includes(unit)
        ? unit + " " + num(n)
        : num(n) + " " + unit;
}
