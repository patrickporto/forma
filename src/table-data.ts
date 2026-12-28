import { language } from "./i18n";
import { tr } from "./i18n";
import { value, type ChartData, type Cell } from "./chart-data";
export type TableActions = {
  diagram?: (
    kind: "board" | "slides",
    title: string,
    result: import("./diagram-render").Rendered,
  ) => Promise<void>;
  view?: (state: string) => void;
  sheet: (data: ChartData) => Promise<void>;
  draft: (text: string) => void;
};
export const normalizeText = (x: string) =>
  x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function filterData(
  data: ChartData,
  query: string,
  filters: Record<number, string>,
) {
  const words = normalizeText(query.trim()).split(/\s+/);
  return {
    ...data,
    rows: data.rows.filter(
      (row) =>
        Object.entries(filters).every(
          ([i, v]) => JSON.stringify(row[+i]) === v,
        ) &&
        words.every((w) =>
          normalizeText(
            row.join(" ") +
              " " +
              row.map((v, i) => value(v, i ? data.unit : undefined)).join(" "),
          ).includes(w),
        ),
    ),
  };
}
export function sheetValues(data: ChartData) {
  return [data.columns, ...data.rows].map((row) =>
    row.map((v) => (typeof v === "string" && /^\s*=/.test(v) ? "'" + v : v)),
  );
}
export function statusTone(name: string, v: Cell) {
  if (
    typeof v !== "string" ||
    !/status|state|situation|situacao|estado|priority|prioridade|etapa|stage|progress|progresso/i.test(
      normalizeText(name),
    )
  )
    return;
  const s = normalizeText(v);
  if (/cancel|block|bloq|urgent|crit|high|alta|fail|atras/.test(s))
    return "red";
  if (/done|conclu|complete|aprov|finaliz|paid|pago|success/.test(s))
    return "green";
  if (/review|revis|medium|media|pend|wait|aguard/.test(s)) return "amber";
  if (/progress|andamento|doing|active|ativo|fazendo/.test(s)) return "blue";
  return "gray";
}
export function fluxTable(text: string, path: string): ChartData | undefined {
  if (!/^(?:me:)?[\w-]+\/flux_list_cards$/.test(path)) return;
  try {
    const result = JSON.parse(text);
    if (
      !Array.isArray(result.data) ||
      !result.data.length ||
      result.data.length > 500
    )
      return;
    const rows = result.data.map((c: any) => {
      if (typeof c.title !== "string" || typeof c.key !== "string")
        throw Error();
      return [
        c.title,
        c.status?.name,
        c.priority,
        c.assignees?.map((a: any) => a.name).join(", "),
        c.dueDate,
        c.project?.name,
        c.key,
      ].map((x) => (typeof x === "string" ? x.slice(0, 4000) : null));
    });
    return {
      title: tr("Flux tasks"),
      kind: "table",
      source: path,
      columns: [
        tr("Title"),
        tr("Status"),
        tr("Priority"),
        tr("Assignee"),
        tr("Due date"),
        tr("Project"),
        "ID",
      ],
      rows,
      fluxPath: path,
      insight: result.nextCursor
        ? tr(
            "More results are available in Flux. This table contains one page.",
          )
        : undefined,
    };
  } catch {
    return;
  }
}

export const sortRows = (
  data: ChartData,
  sort: { index: number; dir: number },
) =>
  sort.index < 0
    ? data.rows
    : [...data.rows].sort((a, b) => {
        const x = a[sort.index],
          y = b[sort.index];
        if (x === null || y === null)
          return Number(x === null) - Number(y === null);
        return (
          sort.dir *
          (typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), language, {
                numeric: true,
              }))
        );
      });
