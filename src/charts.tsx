import { usePages } from "./source-pages";
import { RecordTable } from "./record-table";
import { filterData, type TableActions } from "./table-data";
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
  ChevronDown,
  ChartNoAxesCombined,
} from "lucide-react";
import { type ChartData, type Kind, compatible, csv } from "./chart-data";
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
  const sortedRows = (data: ChartData) =>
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
  const rows = useMemo(() => sortedRows(data), [data, sort]);
  return { rows, sort, order, sortedRows };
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
export function DataView({
  body,
  event,
  actions,
}: {
  body: string;
  event?: string;
  actions?: TableActions;
}) {
  const initial = useMemo(() => JSON.parse(body) as ChartData, [body]);
  const source = usePages(initial, event);
  const data = useMemo(
    () => (source ? { ...initial, rows: source.current.rows } : initial),
    [initial, source?.current],
  );
  const [query, search] = useState("");
  const [filters, filter] = useState<Record<number, string>>({});
  const filtered = useMemo(
    () => filterData(data, query, filters),
    [data, query, filters],
  );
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
  async function download(exportRows = sorted.rows) {
    save(true);
    try {
      const a = document.createElement("a");
      a.download =
        (data.title.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 90) || "data") +
        (table ? ".csv" : ".png");
      a.href = table
        ? URL.createObjectURL(
            new Blob([csv({ ...data, rows: exportRows })], {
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
            {!table && (
              <small>
                {[
                  data.columns[0],
                  data.columns.length === 2 ? data.columns[1] : null,
                  data.unit,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            )}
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
          {!table && (
            <button
              className="plotSave"
              disabled={saving}
              onClick={() => download()}
              aria-label={table ? tr("Download CSV") : tr("Download PNG")}
              title={table ? tr("Download CSV") : tr("Download PNG")}
            >
              <Download />
              <span>{table ? "CSV" : "PNG"}</span>
            </button>
          )}
        </div>
        {table ? (
          <RecordTable
            data={data}
            {...sorted}
            actions={actions}
            filters={filters}
            filter={filter}
            query={query}
            search={search}
            source={source}
            exportRows={async () => {
              const all = await source?.all();
              return all
                ? sorted.sortedRows(
                    filterData({ ...data, rows: all }, query, filters),
                  )
                : undefined;
            }}
            csv={download}
            close={() => expand(false)}
          />
        ) : (
          <Plot data={data} kind={kind} />
        )}
        <div className="plotFoot">
          <span>
            {table && sorted.rows.length !== data.rows.length
              ? sorted.rows.length +
                " / " +
                data.rows.length +
                " " +
                tr("records")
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
