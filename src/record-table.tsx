import { PageBar, type RemotePages } from "./source-pages";
import { McpMenu } from "./mcp-ui";
import { useRef, useState, useLayoutEffect } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  ListFilter,
  Table2,
  LayoutGrid,
  Download,
  TableProperties,
  Text,
  Hash,
  CircleDot,
  Ellipsis,
  MessageSquare,
  Plug,
  X,
  Check,
} from "lucide-react";
import { tr } from "./i18n";
import { value, type ChartData, type Cell } from "./chart-data";
import { statusTone, type TableActions } from "./table-data";
import { showError } from "./dialog";
import "./record-table.css";

type Props = {
  event?: string;
  block?: number;
  data: ChartData;
  rows: Cell[][];
  actions?: TableActions;
  sort: { index: number; dir: number };
  order: (s: { index: number; dir: number }) => void;
  filters: Record<number, string>;
  filter: (f: Record<number, string>) => void;
  query: string;
  search: (q: string) => void;
  source?: RemotePages;
  exportRows: () => Promise<Cell[][] | undefined>;
  csv: (rows?: Cell[][]) => void;
  close: () => void;
};
export function RecordTable({
  event,
  block,
  data,
  rows,
  actions,
  sort,
  order,
  filters,
  filter,
  query,
  search,
  csv,
  source,
  exportRows,
  close,
}: Props) {
  const root = useRef<HTMLDivElement>(null),
    viewport = useRef<HTMLDivElement>(null);
  const [compact, resize] = useState(false),
    [mode, view] = useState<boolean>(),
    [menu, toggle] = useState(""),
    [field, choose] = useState(0),
    [page, go] = useState(0),
    [selected, select] = useState<Cell[]>(),
    [saving, save] = useState(false);
  const cards = mode ?? compact;
  useLayoutEffect(() => {
    resize(root.current!.clientWidth < 520);
    const observer = new ResizeObserver(([e]) =>
      resize(e.contentRect.width < 520),
    );
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  const size = source ? 500 : 50,
    pages = Math.max(1, Math.ceil(rows.length / size)),
    current = Math.min(page, pages - 1),
    items = rows.slice(current * size, current * size + size);
  const viewState = JSON.stringify({
    event,
    block,
    query,
    filters,
    sort,
    page: source?.index ?? current,
    remote: source?.filters,
    token: source?.pageToken,
    selected:
      selected && items.includes(selected)
        ? items.indexOf(selected)
        : undefined,
  });
  const lastView = useRef(viewState);
  useLayoutEffect(() => {
    if (event && lastView.current !== viewState) actions?.view?.(viewState);
    lastView.current = viewState;
  }, [viewState, event, actions]);
  const virtual = useVirtualizer({
    count: items.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => (cards ? 170 : 43),
    overscan: 4,
  });
  useLayoutEffect(() => {
    go(0);
    select(undefined);
  }, [rows]);
  useLayoutEffect(() => {
    virtual.measure();
    viewport.current
      ?.querySelectorAll<HTMLElement>("[data-index]")
      .forEach((node) => virtual.measureElement(node));
    viewport.current?.scrollTo(0, 0);
  }, [rows, current, cards]);
  const sorted = { ...data, rows };
  const cell = (v: Cell, i: number) => {
    const tone = statusTone(data.columns[i], v);
    return tone ? (
      <span className={"recordTag " + tone}>{String(v)}</span>
    ) : (
      <span
        className={
          typeof v === "number" && v < 0 ? "recordNegative" : undefined
        }
      >
        {value(v, i ? data.unit : undefined)}
      </span>
    );
  };
  const sortBy = (index: number) =>
    order({ index, dir: sort.index === index ? -sort.dir : 1 });
  const button = (
    label: string,
    icon: React.ReactNode,
    click: () => void,
    active?: boolean,
    disabled = false,
  ) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={click}
      disabled={disabled}
    >
      {icon}
    </button>
  );
  const flip = (key: string) => toggle(menu === key ? "" : key);
  const excel = async (rows: Cell[][]) => {
    save(true);
    try {
      const { default: write } = await import("write-excel-file");
      await write(
        [
          data.columns.map((value) => ({
            value,
            type: String,
            fontWeight: "bold" as const,
          })),
          ...rows.map((row) =>
            row.map((value) =>
              value === null
                ? null
                : typeof value === "number"
                  ? { value, type: Number }
                  : { value, type: String },
            ),
          ),
        ],
        {
          fileName:
            (data.title.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 90) ||
              "data") + ".xlsx",
          columns: data.columns.map(() => ({ width: 24 })),
          stickyRowsCount: 1,
        },
      );
    } catch (e) {
      void showError(e);
    } finally {
      save(false);
    }
  };
  const active = Object.keys(filters).length;
  const path = data.fluxPath?.replace(/flux_list_cards$/, "flux_get_card");
  function draft(text: string) {
    actions?.view?.(viewState);
    close();
    actions?.draft(text);
  }
  useLayoutEffect(() => {
    if (selected)
      root.current
        ?.querySelector(".recordDetail")
        ?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const nodes = virtual.getVirtualItems();
  const pad = (height: number) =>
    height > 0 ? (
      <tr aria-hidden>
        <td
          colSpan={data.columns.length + 1}
          style={{ height, padding: 0, border: 0 }}
        />
      </tr>
    ) : null;
  return (
    <div
      className="records"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && (menu || selected)) {
          e.preventDefault();
          toggle("");
          select(undefined);
        }
      }}
    >
      {source && <PageBar source={source} />}
      <div className="recordTools">
        <label>
          <Search />
          <input
            type="search"
            aria-label={tr("Filter rows")}
            placeholder={source ? tr("Search this page") : tr("Search")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {button(
          tr("Filter rows"),
          <>
            <ListFilter />
            {active || null}
          </>,
          () => flip("filter"),
          !!active || menu === "filter",
        )}
        {button(
          tr("Sort rows"),
          <ArrowUpDown />,
          () => flip("sort"),
          sort.index >= 0 || menu === "sort",
        )}
        {button(
          cards ? tr("Table") : tr("Cards"),
          cards ? <Table2 /> : <LayoutGrid />,
          () => view(!cards),
        )}
        {button(
          tr("Export"),
          <Download />,
          () => flip("export"),
          menu === "export",
        )}
      </div>
      {menu === "filter" && (
        <div className="recordPanel">
          <select
            aria-label={tr("Column")}
            value={field}
            onChange={(e) => choose(+e.target.value)}
          >
            {data.columns.map((c, i) => (
              <option key={i} value={i}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label={tr("Filter value")}
            value={filters[field] ?? ""}
            onChange={(e) => {
              const next = { ...filters };
              if (e.target.value) next[field] = e.target.value;
              else delete next[field];
              filter(next);
            }}
          >
            <option value="">{tr("All values")}</option>
            {[...new Set(data.rows.map((r) => JSON.stringify(r[field])))].map(
              (k) => (
                <option key={k} value={k}>
                  {value(JSON.parse(k)) || "—"}
                </option>
              ),
            )}
          </select>
        </div>
      )}
      {menu === "sort" && (
        <div className="recordPanel">
          <select
            aria-label={tr("Sort rows")}
            value={sort.index}
            onChange={(e) => order({ index: +e.target.value, dir: 1 })}
          >
            <option value={-1}>{tr("Original order")}</option>
            {data.columns.map((c, i) => (
              <option value={i} key={i}>
                {c}
              </option>
            ))}
          </select>
          {button(
            tr("Reverse order"),
            sort.dir === 1 ? <ArrowUp /> : <ArrowDown />,
            () => sortBy(sort.index),
            undefined,
            sort.index < 0,
          )}
        </div>
      )}
      {menu === "export" && (
        <div className="recordPanel">
          <button disabled={!rows.length || saving} onClick={() => csv()}>
            {source?.multiple ? tr("This page") + " · CSV" : "CSV"}
          </button>
          <button disabled={!rows.length || saving} onClick={() => excel(rows)}>
            {source?.multiple ? tr("This page") + " · Excel" : "Excel"}
          </button>
          {source?.multiple && (
            <>
              <button
                disabled={saving || source.busy}
                onClick={async () => {
                  const all = await exportRows();
                  if (all) csv(all);
                }}
              >
                {tr("All pages")} · CSV
              </button>
              <button
                disabled={saving || source.busy}
                onClick={async () => {
                  const all = await exportRows();
                  if (all) await excel(all);
                }}
              >
                {tr("All pages")} · Excel
              </button>
            </>
          )}
          {actions && source?.multiple && (
            <button
              disabled={saving || source.busy}
              onClick={async () => {
                save(true);
                try {
                  const all = await exportRows();
                  if (all) {
                    await actions.sheet({ ...sorted, rows: all });
                    close();
                  }
                } catch (e) {
                  void showError(e);
                } finally {
                  save(false);
                }
              }}
            >
              <TableProperties />
              {tr("All pages")} · {tr("Create spreadsheet")}
            </button>
          )}
          {actions && (
            <button
              disabled={!rows.length || saving}
              onClick={async () => {
                save(true);
                try {
                  await actions.sheet(sorted);
                  close();
                } catch (e) {
                  void showError(e);
                } finally {
                  save(false);
                }
              }}
            >
              <TableProperties />
              {tr("Create spreadsheet")}
            </button>
          )}
          <small>
            {rows.length === 1
              ? tr("1 record")
              : rows.length + " " + tr("records")}
          </small>
        </div>
      )}
      {!!active && (
        <div className="recordPanel">
          {Object.entries(filters).map(([i, v]) => (
            <button
              key={i}
              onClick={() => {
                const next = { ...filters };
                delete next[+i];
                filter(next);
              }}
            >
              {data.columns[+i]} · {value(JSON.parse(v))}
              <X />
            </button>
          ))}
        </div>
      )}
      {selected && (
        <div className="recordDetail">
          <div>
            {button(tr("Close"), <X />, () => select(undefined))}
            <strong>{value(selected[0])}</strong>
          </div>
          {data.columns.slice(1).map((c, i) => (
            <div key={i}>
              <small>{c}</small>
              {cell(selected[i + 1], i + 1)}
            </div>
          ))}
          {actions && (
            <div>
              <button
                onClick={() =>
                  draft(
                    tr("Ask about this row") +
                      " " +
                      JSON.stringify(
                        Object.fromEntries(
                          data.columns.map((c, i) => [c, selected[i]]),
                        ),
                      ),
                  )
                }
              >
                <MessageSquare />
                {tr("Ask about this row")}
              </button>
              <button onClick={() => flip("mcp")}>
                <Plug />
                {tr("Select an MCP tool")}
              </button>
              {path && (
                <button
                  onClick={() =>
                    draft(
                      "/mcp " +
                        path +
                        " " +
                        JSON.stringify({ ref: selected.at(-1) }),
                    )
                  }
                >
                  <Plug />
                  {tr("Read in Flux")}
                </button>
              )}
            </div>
          )}
          {actions && menu === "mcp" && (
            <McpMenu
              draft="/mcp "
              choose={(name) =>
                draft(
                  "/mcp " +
                    name +
                    " " +
                    JSON.stringify(
                      Object.fromEntries(
                        data.columns.map((c, i) => [c, selected[i]]),
                      ),
                    ),
                )
              }
            />
          )}
        </div>
      )}
      <div className={"recordScroll" + (cards ? " cards" : "")} ref={viewport}>
        {!items.length ? (
          <p role="status">{tr("No results")}</p>
        ) : cards ? (
          <div style={{ height: virtual.getTotalSize(), position: "relative" }}>
            {nodes.map(({ index, start }) => {
              const row = items[index];
              return (
                <div
                  key={index}
                  data-index={index}
                  ref={virtual.measureElement}
                  className="recordCard"
                  style={{ transform: "translateY(" + start + "px)" }}
                >
                  <button onClick={() => select(row)}>
                    <strong>
                      {cell(row[0], 0)}
                      <ChevronRight />
                    </strong>
                    {row.slice(1).map((v, i) =>
                      v != null && v !== "" ? (
                        <span key={i}>
                          <small>{data.columns[i + 1]}</small>
                          {cell(v, i + 1)}
                        </span>
                      ) : null,
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <table aria-label={data.title}>
            <thead>
              <tr>
                <th aria-label={tr("Details")} />
                {data.columns.map((c, i) => {
                  const Icon = data.rows.some((r) => statusTone(c, r[i]))
                    ? CircleDot
                    : data.rows.some((r) => typeof r[i] === "number")
                      ? Hash
                      : Text;
                  return (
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
                      <button onClick={() => sortBy(i)}>
                        <Icon />
                        {c}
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
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {pad(nodes[0]?.start ?? 0)}
              {nodes.map(({ index }) => {
                const row = items[index];
                return (
                  <tr
                    key={index}
                    data-index={index}
                    ref={virtual.measureElement}
                    data-selected={row === selected}
                  >
                    <td>
                      {button(
                        tr("Details"),
                        row === selected ? <Check /> : <Ellipsis />,
                        () => select(row === selected ? undefined : row),
                      )}
                    </td>
                    {row.map((v, i) => (
                      <td
                        key={i}
                        className={typeof v === "number" ? "numeric" : ""}
                      >
                        {i === 0 ? (
                          <button onClick={() => select(row)}>
                            {cell(v, i)}
                          </button>
                        ) : (
                          cell(v, i)
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {pad(virtual.getTotalSize() - (nodes.at(-1)?.end ?? 0))}
            </tbody>
          </table>
        )}
      </div>
      {actions && event && (
        <div className="recordPanel recordFollowup">
          <button
            onClick={() =>
              draft(tr("About this table") + " “" + data.title + "” ")
            }
          >
            <MessageSquare />
            {tr("Ask about this table")}
          </button>
        </div>
      )}
      {pages > 1 && (
        <div className="recordPages">
          {button(
            tr("Previous page"),
            <ChevronLeft />,
            () => go(current - 1),
            undefined,
            current === 0,
          )}
          {current + 1} / {pages}
          {button(
            tr("Next page"),
            <ChevronRight />,
            () => go(current + 1),
            undefined,
            current === pages - 1,
          )}
        </div>
      )}
    </div>
  );
}
