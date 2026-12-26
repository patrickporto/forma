import { dismissDialog } from "./dialog-motion";
import { language } from "./i18n";
import { tr } from "./i18n";
import { useEffect, useState, useMemo, useRef, useLayoutEffect } from "react";
import {
  Maximize2,
  X,
  ChartColumn,
  Table2,
  Download,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChartNoAxesCombined,
} from "lucide-react";
import {
  type ChartData,
  type Kind,
  compatible,
  csv,
  value,
} from "./chart-data";
import { useQuiet } from "./motion";
import { showError } from "./dialog";
import "./charts.css";

const names: Record<Kind, string> = {
  table: tr("Table"),
  line: tr("Line"),
  area: tr("Area"),
  bars: tr("Bars"),
  stacked: tr("Stacked bars"),
  donut: tr("Donut"),
  scatter: tr("Scatter"),
};
type Engine = typeof import("./plot");
const engine = () =>
  import(
    "/assets/plot.js" + new URL(import.meta.url).search
  ) as Promise<Engine>;
function Plot({ data, kind }: { data: ChartData; kind: Kind }) {
  const target = useRef<HTMLDivElement>(null);
  const [status, set] = useState(tr("Loading chart…"));
  const quiet = useQuiet();
  useEffect(() => {
    const el = target.current!;
    let chart: ReturnType<Engine["create"]> | undefined,
      observer: ResizeObserver | undefined,
      disposed = false;
    set(tr("Loading chart…"));
    engine()
      .then((api) => {
        if (disposed) return;
        let narrow = el.clientWidth < 460;
        chart = api.create(el);
        api.draw(chart, data, kind, quiet);
        set("");
        observer = new ResizeObserver(() => {
          if (!chart || disposed || !el.clientWidth) return;
          chart.resize();
          if (narrow !== el.clientWidth < 460) {
            narrow = !narrow;
            api.draw(chart, data, kind, true);
          }
        });
        observer.observe(el);
      })
      .catch(() => {
        if (!disposed) set(tr("Could not open the chart. See the data table."));
      });
    return () => {
      disposed = true;
      observer?.disconnect();
      chart?.dispose();
    };
  }, [data, kind, quiet]);
  return (
    <div className="plotBox">
      <div
        ref={target}
        className="plot"
        role="img"
        aria-label={
          names[kind] +
          " · " +
          data.title +
          ". " +
          data.columns.join(", ") +
          tr(". Values available under Data.")
        }
      />
      {status && <p role="status">{status}</p>}
    </div>
  );
}

function useSorted(data: ChartData) {
  const [sort, order] = useState({ index: -1, dir: 1 });
  const rows = useMemo(
    () =>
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
          }),
    [data, sort],
  );
  return { rows, sort, order };
}
function DataTable({
  data,
  sorted,
}: {
  data: ChartData;
  sorted: ReturnType<typeof useSorted>;
}) {
  const { rows, sort, order } = sorted;
  return (
    <div className="plotTable" tabIndex={0}>
      <table aria-label={data.title}>
        <thead>
          <tr>
            {data.columns.map((name, i) => (
              <th
                key={i}
                aria-sort={
                  sort.index !== i
                    ? "none"
                    : sort.dir === 1
                      ? "ascending"
                      : "descending"
                }
              >
                <button
                  onClick={() =>
                    order({ index: i, dir: sort.index === i ? -sort.dir : 1 })
                  }
                >
                  {name}
                  {sort.index === i ? (
                    sort.dir === 1 ? (
                      <ArrowUp />
                    ) : (
                      <ArrowDown />
                    )
                  ) : (
                    <ChevronDown />
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j} className={typeof v === "number" ? "numeric" : ""}>
                  {value(v, j ? data.unit : undefined)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Expanded({
  close: onDismiss,
  children,
}: {
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => dismissDialog(ref.current, onDismiss);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="plotDialog"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={tr("Expanded view")}
    >
      {children}
    </dialog>
  );
}
export function DataView({ body }: { body: string }) {
  const data = useMemo(() => JSON.parse(body) as ChartData, [body]);
  const [query, search] = useState("");
  const filtered = useMemo(() => {
    const normalize = (s: string) =>
      s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const terms = normalize(query.trim()).split(/\s+/);
    if (!query.trim()) return data;
    return {
      ...data,
      rows: data.rows.filter((row) => {
        const text = normalize(
          row
            .map((cell, i) => value(cell, i ? data.unit : undefined))
            .join(" ") +
            " " +
            row.join(" "),
        );
        return terms.every((term) => text.includes(term));
      }),
    };
  }, [data, query]);
  const sorted = useSorted(filtered);
  const options = useMemo(() => compatible(data), [data]);
  const [kind, select] = useState<Kind>(
    options.includes(data.kind) ? data.kind : options[0] || "table",
  );
  const [table, tab] = useState(
    data.kind === "table" || !options.includes(data.kind),
  );
  const [large, expand] = useState(false);
  const [saving, save] = useState(false);
  async function download() {
    save(true);
    try {
      const a = document.createElement("a");
      a.download =
        (data.title.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 90) || "data") +
        (table ? ".csv" : ".png");
      a.href = table
        ? URL.createObjectURL(
            new Blob([csv({ ...data, rows: sorted.rows })], {
              type: "text/csv;charset=utf-8",
            }),
          )
        : (await engine()).png(data, kind);
      a.click();
      if (table) setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      void showError(e);
    } finally {
      save(false);
    }
  }
  function card(full: boolean) {
    return (
      <section className="plotCard" aria-label={data.title}>
        <div className="plotTop">
          <div className="plotTitle">
            <h3>{data.title}</h3>
            <small>
              {[
                data.columns[0],
                data.columns.length === 2 ? data.columns[1] : null,
                data.unit,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <button
            title={full ? tr("Close") : tr("Expand")}
            aria-label={full ? tr("Close view") : tr("Expand view")}
            onClick={(event) =>
              full
                ? dismissDialog(event.currentTarget.closest("dialog"), () =>
                    expand(false),
                  )
                : expand(true)
            }
          >
            {full ? <X /> : <Maximize2 />}
          </button>
        </div>
        <div className="plotActions">
          {!!options.length && (
            <div className="viewSwitch">
              <button
                aria-label={tr("Chart")}
                aria-pressed={!table}
                onClick={() => tab(false)}
              >
                <ChartColumn />
                <span>{tr("Chart")}</span>
              </button>
              <button
                aria-label={tr("Data")}
                aria-pressed={table}
                onClick={() => tab(true)}
              >
                <Table2 />
                <span>{tr("Data")}</span>
              </button>
            </div>
          )}
          {!table && (
            <label className="plotSelect">
              <select
                aria-label={tr("Chart type")}
                value={kind}
                onChange={(e) => select(e.target.value as Kind)}
              >
                {options.map((k) => (
                  <option key={k} value={k}>
                    {names[k]}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
          )}
          <button
            className="plotSave"
            disabled={saving}
            onClick={download}
            aria-label={table ? tr("Download CSV") : tr("Download PNG")}
            title={table ? tr("Download CSV") : tr("Download PNG")}
          >
            <Download />
            <span>{table ? "CSV" : "PNG"}</span>
          </button>
        </div>
        {table ? (
          <>
            <div className="uiFilter">
              <input
                aria-label={tr("Filter rows")}
                type="search"
                placeholder={tr("Filter rows")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <span role="status">
                {sorted.rows.length} / {data.rows.length}
              </span>
            </div>
            <DataTable data={data} sorted={sorted} />
            {!sorted.rows.length && <p role="status">{tr("No results")}</p>}
          </>
        ) : (
          <Plot data={data} kind={kind} />
        )}
        <div className="plotFoot">
          <span>
            {table && query.trim()
              ? tr("CSV includes only filtered rows")
              : data.rows.length === 1
                ? tr("1 record")
                : data.rows.length + " " + tr("records")}
          </span>
          {data.illustrative ? (
            <b>{tr("Illustrative data")}</b>
          ) : (
            data.source && (
              <span>
                {tr("Source ·")} {data.source}
              </span>
            )
          )}
        </div>
        {data.insight && (
          <div className="plotInsight">
            <ChartNoAxesCombined />
            <span>{data.insight}</span>
          </div>
        )}
      </section>
    );
  }
  return (
    <div className="plotReply">
      {card(false)}
      {large && <Expanded close={() => expand(false)}>{card(true)}</Expanded>}
    </div>
  );
}
